"""Workers added to a lab, removed and brought back:
`docs/architecture/api/lab-placing.md`."""

from itertools import count
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Connection, delete, func, insert, select, update

from climb.lab.connecting import ConnectionChanges, refuse_loop, rewired, store_lines
from climb.lab.current import TAKEN, LabMissing, LabStore, Moved, NameRefused, locked, named
from climb.lab.system import WORKERS, Name
from climb.lab.table import lab_connections, lab_parts, lab_worker_inputs, lab_workers, labs
from climb.schema.lab import Lab, LabConnection, PartKind, Place


class WorkersFull(ValueError):
    def __init__(self) -> None:
        super().__init__(f"A lab holds at most {WORKERS} functions.")


class NewWorker(BaseModel):
    """`source` is the part whose value its input takes, or none. `changes`
    are made once the worker is there, as to insert it into a connection."""

    model_config = ConfigDict(extra="forbid")

    # minted by the page, so a repeated save adds one worker
    id: Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[\w-]+$")]
    place: Place
    source: Name | None = None
    changes: ConnectionChanges = ConnectionChanges()


type Workers = Annotated[list[Name], Field(min_length=1, max_length=WORKERS)]


class RemovedWorkers(BaseModel):
    """Removed together or not at all. `changes` are made while the workers are
    there: before a removal, and after a return."""

    model_config = ConfigDict(extra="forbid")

    workers: Workers
    changes: ConnectionChanges = ConnectionChanges()


class RestoredWorkers(RemovedWorkers):
    """With the connections they had. `answer` is the one that gave the lab's
    answer, or none."""

    connections: list[LabConnection] = Field(default=[], max_length=1024)
    answer: Name | None = None


def placed(store: LabStore, user_id: str, lab_id: str, new: NewWorker) -> Lab:
    """The lab with the worker, whose code returns its one input."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        lab = _read(store, conn, lab_id)
        # a removed one too
        part = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == new.id)
        if conn.execute(select(lab_parts.c.id).where(part)).first() is not None:
            return lab
        if len(lab.workers) >= WORKERS:
            raise WorkersFull
        names = {each.id: each.name for each in (*lab.inputs, *lab.workers)}
        if new.source is not None and new.source not in names:
            raise Moved(new.source)
        takes = "value" if new.source is None else _parameter(names[new.source])
        code = f"def run({takes}):\n    return {takes}\n"
        last = select(func.max(lab_parts.c.position)).where(lab_parts.c.lab_id == lab_id)
        row = {
            "id": new.id, "kind": PartKind.WORKER, "name": _free(set(names.values())),
            "position": conn.execute(last).scalar_one() + 1, "x": new.place.x, "y": new.place.y,
        }  # fmt: skip
        worker = {"id": new.id, "code": code, "version": 1, "draft": code, "draft_version": 1}
        given = {"worker": new.id, "name": takes, "position": 0, "optional": False}
        for table, one in ((lab_parts, row), (lab_workers, worker), (lab_worker_inputs, given)):
            conn.execute(insert(table).values(lab_id=lab_id, **one))
        if new.source is not None:
            store_lines(conn, lab_id, {}, {(new.id, takes): new.source})
        return rewired(store, conn, lab_id, new.changes)


def removed(store: LabStore, user_id: str, lab_id: str, gone: RemovedWorkers) -> Lab:
    """The lab without the workers and their connections. Their code stays
    stored."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        rewired(store, conn, lab_id, gone.changes)
        _mark(conn, lab_id, gone.workers, removed=True)
        of = lab_connections.c
        ends = of.worker.in_(gone.workers) | of.source.in_(gone.workers)
        conn.execute(delete(lab_connections).where(of.lab_id == lab_id, ends))
        answers = (labs.c.id == lab_id) & labs.c.output.in_(gone.workers)
        conn.execute(update(labs).where(answers).values(output=None))
        return _read(store, conn, lab_id)


def restored(store: LabStore, user_id: str, lab_id: str, back: RestoredWorkers) -> Lab:
    """The lab with the workers again. A connection to an input that another
    device connected meanwhile stays away."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        before = _read(store, conn, lab_id)
        absent = set(back.workers) - {each.id for each in before.workers}
        if len(before.workers) + len(absent) > WORKERS:
            raise WorkersFull
        _refuse_taken(conn, before, absent)
        _mark(conn, lab_id, back.workers, removed=False)
        lab = _read(store, conn, lab_id)
        workers = {each.id for each in lab.workers}
        sources = workers | {each.id for each in lab.inputs}
        held = {(each.worker, each.input): each.source for each in lab.connections}
        own = {
            (each.worker, each.input): each.source
            for each in back.connections
            if absent & {each.worker, each.source}
            and each.worker in workers
            and each.source in sources
        }
        lines = own | held
        refuse_loop(lab, lines)
        store_lines(conn, lab_id, held, lines)
        if back.answer in absent and lab.output is None:
            conn.execute(update(labs).where(labs.c.id == lab_id).values(output=back.answer))
        return rewired(store, conn, lab_id, back.changes)


def _read(store: LabStore, conn: Connection, lab_id: str) -> Lab:
    return store.read(conn, labs.c.id == lab_id)[0]


def _mark(conn: Connection, lab_id: str, workers: list[str], *, removed: bool) -> None:
    """Raises `LabMissing` where the lab never had one of the workers."""
    of = lab_parts.c
    these = (of.lab_id == lab_id) & (of.kind == PartKind.WORKER) & of.id.in_(workers)
    marked = conn.scalars(update(lab_parts).where(these).values(removed=removed).returning(of.id))
    if unknown := set(workers) - set(marked):
        raise LabMissing(min(unknown))


def _refuse_taken(conn: Connection, lab: Lab, absent: set[str]) -> None:
    of = lab_parts.c
    names = (
        select(of.name)
        .where(of.lab_id == lab.id, of.id.in_(absent), of.removed)
        .order_by(of.position)
    )
    taken = {each.name for each in (*lab.inputs, *lab.workers)}
    for name in conn.scalars(names):
        if name in taken:
            raise NameRefused(TAKEN.format(name))
        # two removed one after the other can share a name
        taken.add(name)


def _free(names: set[str]) -> str:
    numbered = (f"function_{number}" for number in count(2))
    return "function" if "function" not in names else next(n for n in numbered if n not in names)


def _parameter(name: str) -> str:
    # a scenario can name a part as Python names nothing
    try:
        return named(name)
    except NameRefused:
        return "value"

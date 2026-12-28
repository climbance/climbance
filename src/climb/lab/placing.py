"""Workers added to a lab, removed and brought back:
`docs/architecture/api/lab-placing.md`."""

from itertools import count
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Connection, delete, func, insert, select, update

from climb.lab.connecting import refuse_loop, store_lines
from climb.lab.current import TAKEN, LabMissing, LabStore, Moved, NameRefused, locked, named
from climb.lab.system import WORKERS, Name
from climb.lab.table import lab_connections, lab_parts, lab_worker_inputs, lab_workers, labs
from climb.schema.lab import Lab, LabConnection, PartKind, Place


class WorkersFull(ValueError):
    def __init__(self) -> None:
        super().__init__(f"A lab holds at most {WORKERS} functions.")


class NewWorker(BaseModel):
    """`source` is the part whose value its input takes, or none."""

    model_config = ConfigDict(extra="forbid")

    # minted by the page, so a repeated save adds one worker
    id: Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[\w-]+$")]
    place: Place
    source: Name | None = None


class RestoredWorker(BaseModel):
    """The connections it had, and whether it gave the answer."""

    model_config = ConfigDict(extra="forbid")

    connections: list[LabConnection] = Field(default=[], max_length=1024)
    answers: bool = False


def placed(store: LabStore, user_id: str, lab_id: str, new: NewWorker) -> Lab:
    """The lab with the worker, whose code returns its one input."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        lab = _read(store, conn, lab_id)
        if _kind(conn, lab_id, new.id) is not None:
            return lab
        _refuse_full(lab)
        names = {each.id: each.name for each in (*lab.inputs, *lab.workers)}
        if new.source is not None and new.source not in names:
            raise Moved(new.source)
        takes = "value" if new.source is None else _parameter(names[new.source])
        code = f"def run({takes}):\n    return {takes}\n"
        last = select(func.max(lab_parts.c.position)).where(lab_parts.c.lab_id == lab_id)
        part = {
            "id": new.id, "kind": PartKind.WORKER, "name": _free(set(names.values())),
            "position": conn.execute(last).scalar_one() + 1, "x": new.place.x, "y": new.place.y,
        }  # fmt: skip
        worker = {"id": new.id, "code": code, "version": 1, "draft": code, "draft_version": 1}
        given = {"worker": new.id, "name": takes, "position": 0, "optional": False}
        for table, row in ((lab_parts, part), (lab_workers, worker), (lab_worker_inputs, given)):
            conn.execute(insert(table).values(lab_id=lab_id, **row))
        if new.source is not None:
            store_lines(conn, lab_id, {}, {(new.id, takes): new.source})
        return _read(store, conn, lab_id)


def removed(store: LabStore, user_id: str, lab_id: str, part_id: str) -> Lab:
    """The lab without the worker and its connections. The worker's code stays
    stored."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        if _kind(conn, lab_id, part_id) is not PartKind.WORKER:
            raise LabMissing(part_id)
        _mark(conn, lab_id, part_id, removed=True)
        of = lab_connections.c
        ends = (of.worker == part_id) | (of.source == part_id)
        conn.execute(delete(lab_connections).where(of.lab_id == lab_id, ends))
        answers = (labs.c.id == lab_id) & (labs.c.output == part_id)
        conn.execute(update(labs).where(answers).values(output=None))
        return _read(store, conn, lab_id)


def restored(store: LabStore, user_id: str, lab_id: str, part_id: str, had: RestoredWorker) -> Lab:
    """The lab with the worker again. A connection to an input that another
    device connected meanwhile stays away."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        if _kind(conn, lab_id, part_id) is not PartKind.WORKER:
            raise LabMissing(part_id)
        before = _read(store, conn, lab_id)
        if any(each.id == part_id for each in before.workers):
            return before
        _refuse_full(before)
        part = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == part_id)
        name = conn.execute(select(lab_parts.c.name).where(part)).scalar_one()
        if any(each.name == name for each in (*before.inputs, *before.workers)):
            raise NameRefused(TAKEN.format(name))
        _mark(conn, lab_id, part_id, removed=False)
        lab = _read(store, conn, lab_id)
        workers = {each.id for each in lab.workers}
        sources = workers | {each.id for each in lab.inputs}
        held = {(each.worker, each.input): each.source for each in lab.connections}
        own = {
            (each.worker, each.input): each.source
            for each in had.connections
            if part_id in (each.worker, each.source)
            and each.worker in workers
            and each.source in sources
        }
        lines = own | held
        refuse_loop(lab, lines)
        store_lines(conn, lab_id, held, lines)
        if had.answers and lab.output is None:
            conn.execute(update(labs).where(labs.c.id == lab_id).values(output=part_id))
        return _read(store, conn, lab_id)


def _read(store: LabStore, conn: Connection, lab_id: str) -> Lab:
    return store.read(conn, labs.c.id == lab_id)[0]


def _kind(conn: Connection, lab_id: str, part_id: str) -> PartKind | None:
    """Of a removed part too."""
    part = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == part_id)
    return conn.execute(select(lab_parts.c.kind).where(part)).scalar()


def _mark(conn: Connection, lab_id: str, part_id: str, *, removed: bool) -> None:
    part = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == part_id)
    conn.execute(update(lab_parts).where(part).values(removed=removed))


def _refuse_full(lab: Lab) -> None:
    if len(lab.workers) >= WORKERS:
        raise WorkersFull


def _free(names: set[str]) -> str:
    numbered = (f"function_{number}" for number in count(2))
    return "function" if "function" not in names else next(n for n in numbered if n not in names)


def _parameter(name: str) -> str:
    # a scenario can name a part as Python names nothing
    try:
        return named(name)
    except NameRefused:
        return "value"

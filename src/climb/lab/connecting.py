"""Changes to a lab's connections: `docs/architecture/api/lab.md`, Changing a
connection."""

from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import Connection, delete, insert, select, update

from climb.lab.current import LabMissing, LabStore, Moved, locked
from climb.lab.system import Connection as SystemConnection
from climb.lab.system import InvalidSystem, Name, System, WorkerInputs, startable
from climb.lab.table import lab_connections, labs
from climb.schema.lab import Lab, LabConnections

# a worker's input, and the source of each
type End = tuple[str, str]
type Lines = dict[End, str]


class SourceChange(BaseModel):
    """`old` is the source the page showed. None stands for no connection."""

    model_config = ConfigDict(extra="forbid")

    old: Name | None
    new: Name | None


class InputChange(SourceChange):
    worker: Name
    input: Name


class ConnectionChanges(BaseModel):
    """Saved together or not at all, so a line that moves is never lost."""

    model_config = ConfigDict(extra="forbid")

    inputs: list[InputChange] = Field(default=[], max_length=64)
    answer: SourceChange | None = None

    @model_validator(mode="after")
    def _each_input_once(self) -> Self:
        if len({(each.worker, each.input) for each in self.inputs}) < len(self.inputs):
            raise ValueError("an input is changed twice")
        return self


def reconnected(
    store: LabStore, user_id: str, lab_id: str, changes: ConnectionChanges
) -> LabConnections:
    """The connections the lab then holds."""
    with store.root.begin() as conn:
        # locked: of two devices' changes that close a loop, one is refused
        locked(conn, user_id, lab_id)
        now = rewired(store, conn, lab_id, changes)
    return LabConnections(connections=now.connections, output=now.output)


def rewired(store: LabStore, conn: Connection, lab_id: str, changes: ConnectionChanges) -> Lab:
    """The locked lab with the changes. Raises `Moved` where an input has
    another source than the page showed."""
    lab = store.read(conn, labs.c.id == lab_id)[0]
    _known(lab, changes)
    held = {(each.worker, each.input): each.source for each in lab.connections}
    output = _changed(lab.output, changes.answer) if changes.answer else lab.output
    after: dict[End, str | None] = {**held}
    for each in changes.inputs:
        after[each.worker, each.input] = _changed(held.get((each.worker, each.input)), each)
    lines = {end: source for end, source in after.items() if source is not None}
    # a line taken away closes no loop, and can be how one is repaired
    if lines.items() - held.items():
        refuse_loop(lab, lines)
    store_lines(conn, lab_id, held, lines)
    if output != lab.output:
        conn.execute(update(labs).where(labs.c.id == lab_id).values(output=output))
    return store.read(conn, labs.c.id == lab_id)[0]


def _known(lab: Lab, changes: ConnectionChanges) -> None:
    workers = {each.id for each in lab.workers}
    sources = {each.new for each in changes.inputs} - {None}
    if unknown := sources - workers - {each.id for each in lab.inputs}:
        raise LabMissing(min(filter(None, unknown)))
    if unknown := {each.worker for each in changes.inputs} - workers:
        raise LabMissing(min(unknown))
    if changes.answer and changes.answer.new not in {None, *workers}:
        raise InvalidSystem("The answer comes from a function.")


def _changed(held: str | None, change: SourceChange) -> str | None:
    # a save repeated after its answer was lost finds its own source
    if held not in (change.old, change.new):
        raise Moved("the connections")
    return change.new


def refuse_loop(lab: Lab, lines: Lines) -> None:
    takes: WorkerInputs = {each.id: each.inputs for each in lab.workers}
    system = System(
        inputs=[each.id for each in lab.inputs],
        workers={each.id: each.code for each in lab.workers},
        connections=[
            SystemConnection(source=source, worker=worker, input=name)
            for (worker, name), source in lines.items()
        ],
        names={each.id: each.name for each in (*lab.inputs, *lab.workers)},
    )
    startable(system, takes)


def store_lines(
    conn: Connection,
    lab_id: str,
    held: Lines,
    lines: Lines,
) -> None:
    of = lab_connections.c
    last = select(of.position).where(of.lab_id == lab_id).order_by(of.position.desc()).limit(1)
    position = conn.scalar(last)
    after = 0 if position is None else position + 1
    for worker, name in held.keys() | lines.keys():
        source = lines.get((worker, name))
        line = (of.lab_id == lab_id) & (of.worker == worker) & (of.input == name)
        if source is None:
            conn.execute(delete(lab_connections).where(line))
        elif (worker, name) not in held:
            row = {"lab_id": lab_id, "worker": worker, "input": name, "source": source}
            conn.execute(insert(lab_connections).values(position=after, **row))
        elif source != held[worker, name]:
            conn.execute(update(lab_connections).where(line).values(source=source))

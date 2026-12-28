"""A system of workers, and why one is refused:
`docs/architecture/api/lab.md`."""

import hashlib
import json
from collections import Counter
from collections.abc import Mapping, Sequence
from graphlib import CycleError, TopologicalSorter
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from climb.ids import new_id
from climb.lab.session import Loaded, opened
from climb.schema.lab import WorkerInput

# no null character, which a text column refuses
type Name = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[^\x00]+$")]
type Code = Annotated[str, Field(max_length=65_536)]
# the most workers of one system
WORKERS = 32
# by the worker's id
type WorkerInputs = Mapping[str, list[WorkerInput]]


class InvalidSystem(ValueError):
    """Why a system, or a request to it, cannot run. One reason per line."""

    def __init__(self, *reasons: str) -> None:
        super().__init__("\n".join(reasons))


class Connection(BaseModel):
    """`source` is a system input, or a worker whose output is passed."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    source: Name
    worker: Name
    input: Name


class Idle(BaseModel):
    """A worker a request leaves out. `missing` names its required inputs with
    no connection. `cause` is the worker that misses one: itself, or the first
    it waits for."""

    worker: str
    missing: list[str]
    cause: str


class System(BaseModel):
    """Every field but `names` refers to a part by its id. A part that `names`
    leaves out is called by its id, as each part of a scenario is."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    inputs: list[Name] = Field(max_length=32)
    # each worker's code
    workers: dict[Name, Code] = Field(max_length=WORKERS)
    connections: list[Connection] = Field(max_length=256)
    # the worker whose output is the system's. None where nothing answers
    output: Name | None = None
    names: dict[Name, Name] = Field(default={}, max_length=64)

    def name_of(self, part: str) -> str:
        return self.names.get(part, part)

    def copied(self) -> System:
        """The same system, each part under a new id."""
        ids = {part: new_id() for part in (*self.inputs, *self.workers)}
        return System(
            inputs=[ids[each] for each in self.inputs],
            workers={ids[each]: code for each, code in self.workers.items()},
            connections=[
                Connection(source=ids[each.source], worker=ids[each.worker], input=each.input)
                for each in self.connections
            ],
            output=None if self.output is None else ids[self.output],
            names={ids[each]: self.name_of(each) for each in ids},
        )

    @property
    def revision(self) -> str:
        """The same however the system's parts are listed."""
        parts = {
            "inputs": sorted(self.inputs),
            "workers": self.workers,
            "connections": sorted(
                [each.worker, each.input, each.source] for each in self.connections
            ),
            "output": self.output,
            "names": {each: self.name_of(each) for each in (*self.inputs, *self.workers)},
        }
        return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()


async def accepted(system: System, *, broker: str | None = None) -> WorkerInputs:
    """Each worker's inputs, by its id, once a session has loaded its code. An
    input can be left unconnected, and a connection to no input is refused."""
    operation_order(system)
    # the sandbox knows a worker by its name, which its errors say
    called = {system.name_of(each): code for each, code in system.workers.items()}
    async with opened(called, broker=broker) as session:
        loaded = {each: session.loaded[system.name_of(each)] for each in system.workers}
    problems = [
        _unloaded(system.name_of(part), worker)
        for part, worker in loaded.items()
        if worker.error is not None
    ] or [
        f"A connection ends at {system.name_of(each.worker)}'s input {each.input}, "
        "which its code does not have."
        for each in system.connections
        if not _takes(loaded[each.worker].parameters, each)
    ]
    _refuse(problems)
    return {part: worker.parameters for part, worker in loaded.items()}


async def inputs_of(
    part: str, name: str, code: str, *, broker: str | None = None
) -> list[WorkerInput]:
    """The inputs of one worker's code. Refuses code that cannot load."""
    async with opened({name: code}, broker=broker) as session:
        worker = session.loaded[name]
    if worker.error is not None:
        raise InvalidSystem(_unloaded(name, worker))
    return worker.parameters


def startable(system: System, inputs: WorkerInputs) -> System:
    """The part of the system a request runs, from the inputs its code is known
    to have. Refuses one whose description is wrong or that loops."""
    fitting = _fitting(system, inputs)
    operation_order(fitting)
    left = {each.worker for each in idle(system, inputs)}
    return system.model_copy(
        update={
            "workers": {part: code for part, code in system.workers.items() if part not in left},
            "connections": [each for each in fitting.connections if each.worker not in left],
            "output": None if system.output in left else system.output,
        }
    )


def idle(system: System, inputs: WorkerInputs) -> list[Idle]:
    """Each worker a request leaves out, after those it receives from."""
    fitting = _fitting(system, inputs)
    found: dict[str, Idle] = {}
    for part in operation_order(fitting):
        into = {each.input: each.source for each in fitting.connections if each.worker == part}
        required = [each.name for each in inputs[part] if not each.optional]
        missing = [name for name in required if name not in into]
        causes = [found[source].cause for source in into.values() if source in found]
        if missing or causes:
            found[part] = Idle(worker=part, missing=missing, cause=part if missing else causes[0])
    return list(found.values())


def _fitting(system: System, inputs: WorkerInputs) -> System:
    """Without the connections to an input the code lacks."""
    kept = [
        each
        for each in system.connections
        if each.worker not in inputs or _takes(inputs[each.worker], each)
    ]
    return system.model_copy(update={"connections": kept})


def _takes(inputs: Sequence[WorkerInput], connection: Connection) -> bool:
    return any(each.name == connection.input for each in inputs)


def operation_order(system: System) -> list[str]:
    """The workers, each after every worker it receives from. Raises where the
    system's own description is wrong, which needs no worker loaded."""
    _refuse(_misdescribed(system))
    # by name: equal systems run in one order, whatever ids their parts have
    sources = {worker: dict[str, None]() for worker in sorted(system.workers, key=system.name_of)}
    for each in sorted(system.connections, key=lambda each: system.name_of(each.source)):
        if each.source in sources:
            sources[each.worker][each.source] = None
    try:
        return list(TopologicalSorter(sources).static_order())
    except CycleError as loop:
        said = f"The connections form a loop: {' → '.join(map(system.name_of, loop.args[1]))}."
        raise InvalidSystem(said) from None


def _refuse(reasons: list[str]) -> None:
    if reasons:
        raise InvalidSystem(*reasons)


def _misdescribed(system: System) -> list[str]:
    called = Counter(system.name_of(each) for each in (*system.inputs, *system.workers))
    problems = [
        f"{name} names two things in the system."
        for name, times in sorted(called.items())
        if times > 1
    ]
    connected = set[tuple[str, str]]()
    for each in system.connections:
        if each.source not in system.workers and each.source not in system.inputs:
            said = f"A connection starts at {each.source}, which is not in the system."
            problems.append(said)
        if each.worker not in system.workers:
            said = f"A connection ends at {each.worker}, which is not a worker."
            problems.append(said)
        if (each.worker, each.input) in connected:
            said = f"{system.name_of(each.worker)} has two connections to its input {each.input}."
            problems.append(said)
        connected.add((each.worker, each.input))
    if system.output is not None and system.output not in system.workers:
        said = f"The output comes from {system.output}, which is not a worker."
        problems.append(said)
    return problems


def _unloaded(name: str, worker: Loaded) -> str:
    return f"{name} did not load: {worker.error}"

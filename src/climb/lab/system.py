"""A system of workers, and why one is refused:
`docs/architecture/api/lab.md`."""

import hashlib
import json
from collections import Counter
from collections.abc import Mapping
from graphlib import CycleError, TopologicalSorter
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from climb.ids import new_id
from climb.lab.session import Loaded, opened

# no null character, which a text column refuses
type Name = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[^\x00]+$")]
type Code = Annotated[str, Field(max_length=65_536)]


class Reason(BaseModel):
    """`worker` is the id of the worker at fault, where there is one."""

    text: str
    worker: str | None = None


class InvalidSystem(ValueError):
    """Why a system, or a request to it, cannot run. One reason per line."""

    def __init__(self, *reasons: Reason) -> None:
        super().__init__("\n".join(each.text for each in reasons))
        self.reasons = reasons


class Connection(BaseModel):
    """`source` is a system input, or a worker whose output is passed."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    source: Name
    worker: Name
    input: Name


class System(BaseModel):
    """Every field but `names` refers to a part by its id. A part that `names`
    leaves out is called by its id, as each part of a scenario is."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    inputs: list[Name] = Field(max_length=32)
    # each worker's code
    workers: dict[Name, Code] = Field(max_length=32)
    connections: list[Connection] = Field(max_length=256)
    # the worker whose output is the system's
    output: Name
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
            output=ids[self.output],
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


async def accepted(system: System, *, broker: str | None = None) -> None:
    """Refuses a system that cannot run, once a session has loaded its code."""
    operation_order(system)
    # the sandbox knows a worker by its name, which its errors say
    called = {system.name_of(each): code for each, code in system.workers.items()}
    async with opened(called, broker=broker) as session:
        loaded = {each: session.loaded[system.name_of(each)] for each in system.workers}
        _refuse(_unfit(system, loaded))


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
        raise InvalidSystem(Reason(text=said)) from None


def _refuse(reasons: list[Reason]) -> None:
    if reasons:
        raise InvalidSystem(*reasons)


def _misdescribed(system: System) -> list[Reason]:
    called = Counter(system.name_of(each) for each in (*system.inputs, *system.workers))
    problems = [
        Reason(text=f"{name} names two things in the system.")
        for name, times in sorted(called.items())
        if times > 1
    ]
    connected = set[tuple[str, str]]()
    for each in system.connections:
        if each.source not in system.workers and each.source not in system.inputs:
            said = f"A connection starts at {each.source}, which is not in the system."
            problems.append(Reason(text=said))
        if each.worker not in system.workers:
            said = f"A connection ends at {each.worker}, which is not a worker."
            problems.append(Reason(text=said))
        if (each.worker, each.input) in connected:
            said = f"{system.name_of(each.worker)} has two connections to its input {each.input}."
            problems.append(Reason(text=said, worker=each.worker))
        connected.add((each.worker, each.input))
    if system.output not in system.workers:
        said = f"The output comes from {system.output}, which is not a worker."
        problems.append(Reason(text=said))
    return problems


def _unfit(system: System, loaded: Mapping[str, Loaded]) -> list[Reason]:
    """Where the connections and the workers' own inputs disagree."""
    problems: list[Reason] = []
    for part, worker in loaded.items():
        name = system.name_of(part)
        if worker.error is not None:
            said = f"{name} did not load: {worker.error}"
            problems.append(Reason(text=said, worker=None if worker.unreached else part))
            continue
        connected = {each.input for each in system.connections if each.worker == part}
        problems += [
            Reason(text=f"{name} has no connection to its input {each}.", worker=part)
            for each in worker.inputs
            if each not in connected and each not in worker.optional
        ]
        problems += [
            Reason(
                text=f"A connection ends at {name}'s input {each}, which its code does not have.",
                worker=part,
            )
            for each in sorted(connected - set(worker.inputs))
        ]
    return problems

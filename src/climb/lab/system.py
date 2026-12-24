"""A system of workers, and why one is refused:
`docs/architecture/api/lab.md`."""

import hashlib
import json
from collections.abc import Mapping
from graphlib import CycleError, TopologicalSorter
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from climb.lab.session import Loaded, opened

# no null character, which a text column refuses
type Name = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[^\x00]+$")]
type Code = Annotated[str, Field(max_length=65_536)]


class InvalidSystem(ValueError):
    """Why a system, or a request to it, cannot run. One problem per line."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__("\n".join(problems))


class Connection(BaseModel):
    """`source` is a system input, or a worker whose output is passed."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    source: Name
    worker: Name
    input: Name


class System(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    inputs: list[Name] = Field(max_length=32)
    # each worker's code, by the worker's name
    workers: dict[Name, Code] = Field(max_length=32)
    connections: list[Connection] = Field(max_length=256)
    # the worker whose output is the system's
    output: Name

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
        }
        return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()


async def accepted(system: System, *, broker: str | None = None) -> None:
    """Refuses a system that cannot run, once a session has loaded its code."""
    operation_order(system)
    async with opened(system.workers, broker=broker) as session:
        _refuse(_unfit(system, session.loaded))


def operation_order(system: System) -> list[str]:
    """The workers, each after every worker it receives from. Raises where the
    system's own description is wrong, which needs no worker loaded."""
    _refuse(_misdescribed(system))
    # sorted: equal systems share a revision, and so an order
    sources = {worker: set[str]() for worker in sorted(system.workers)}
    for each in sorted(system.connections, key=lambda each: each.source):
        if each.source in sources:
            sources[each.worker].add(each.source)
    try:
        return list(TopologicalSorter(sources).static_order())
    except CycleError as loop:
        raise InvalidSystem([f"The connections form a loop: {' → '.join(loop.args[1])}."]) from None


def _refuse(problems: list[str]) -> None:
    if problems:
        raise InvalidSystem(problems)


def _misdescribed(system: System) -> list[str]:
    problems = [
        f"{name} names two things in the system."
        for name in sorted({*system.inputs, *system.workers})
        if system.inputs.count(name) + (name in system.workers) > 1
    ]
    connected = set[tuple[str, str]]()
    for each in system.connections:
        if each.source not in system.workers and each.source not in system.inputs:
            problems.append(f"A connection starts at {each.source}, which is not in the system.")
        if each.worker not in system.workers:
            problems.append(f"A connection ends at {each.worker}, which is not a worker.")
        if (each.worker, each.input) in connected:
            problems.append(f"{each.worker} has two connections to its input {each.input}.")
        connected.add((each.worker, each.input))
    if system.output not in system.workers:
        problems.append(f"The output comes from {system.output}, which is not a worker.")
    return problems


def _unfit(system: System, loaded: Mapping[str, Loaded]) -> list[str]:
    """Where the connections and the workers' own inputs disagree."""
    problems: list[str] = []
    for name, worker in loaded.items():
        if worker.error is not None:
            problems.append(f"{name} did not load: {worker.error}")
            continue
        connected = {each.input for each in system.connections if each.worker == name}
        problems += [
            f"{name} has no connection to its input {each}."
            for each in worker.inputs
            if each not in connected and each not in worker.optional
        ]
        problems += [
            f"A connection ends at {name}'s input {each}, which its code does not have."
            for each in sorted(connected - set(worker.inputs))
        ]
    return problems

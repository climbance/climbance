import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from climb_harness.extraction import Field, check_schema

type CaseSet = Literal["visible", "hidden"]


@dataclass(frozen=True)
class Case:
    id: str
    input: str
    expected: tuple[str, ...]
    slice: str
    set: CaseSet


@dataclass(frozen=True)
class AITask:
    id: str
    interface: str
    metric: str
    bar: float
    floors: dict[str, float]
    documents: tuple[dict[str, str], ...]
    cases: tuple[Case, ...]
    metric_params: dict[str, int] = field(default_factory=dict[str, int])
    # what the interface is called with beside each input, such as `k`
    interface_params: dict[str, int] = field(default_factory=dict[str, int])
    # the fields an extraction component fills; a case's key is one JSON
    # value per field, in this order
    schema: tuple[Field, ...] = ()
    # the most tokens one case may spend, and the indexing pass; none is no
    # limit
    token_budget: int | None = None
    index_budget: int | None = None

    def __post_init__(self) -> None:
        unfloored = {case.slice for case in self.cases} - set(self.floors)
        if unfloored:
            raise ValueError(f"slices with no floor: {sorted(unfloored)}")
        ids = [case.id for case in self.cases]
        if len(set(ids)) != len(ids):
            raise ValueError("case ids repeat")
        if self.interface == "extraction":
            self._check_extraction()

    def _check_extraction(self) -> None:
        check_schema(self.schema)
        if self.documents:
            # a hidden document must not be served, so each is a case's input
            raise ValueError("an extraction task's documents are its cases' inputs")
        for case in self.cases:
            if len(case.expected) != len(self.schema):
                raise ValueError(f"case {case.id}: a key names every field of the schema")
            if all(json.loads(value) is None for value in case.expected):
                raise ValueError(f"case {case.id}: its document states no field")

    def cases_in(self, which: CaseSet) -> list[Case]:
        # sorted: the cases reach the component in one fixed order
        return sorted((c for c in self.cases if c.set == which), key=lambda c: c.id)


def load_task(path: Path) -> AITask:
    return task_from(json.loads(path.read_text()))


def task_from(raw: dict[str, Any]) -> AITask:
    # copied: the pops below leave the caller's dict whole
    raw = dict(raw)
    metric = dict(raw.pop("metric"))
    cases = tuple(
        Case(
            id=c["id"],
            input=c["input"],
            expected=tuple(c["expected"]),
            slice=c["slice"],
            set=c["set"],
        )
        for c in raw.pop("cases")
    )
    return AITask(
        metric=metric.pop("name"),
        metric_params=metric,
        cases=cases,
        documents=tuple(raw.pop("documents", ())),
        schema=tuple(raw.pop("schema", ())),
        **raw,
    )

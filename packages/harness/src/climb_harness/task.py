import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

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

    def __post_init__(self) -> None:
        unfloored = {case.slice for case in self.cases} - set(self.floors)
        if unfloored:
            raise ValueError(f"slices with no floor: {sorted(unfloored)}")
        ids = [case.id for case in self.cases]
        if len(set(ids)) != len(ids):
            raise ValueError("case ids repeat")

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
        documents=tuple(raw.pop("documents")),
        **raw,
    )

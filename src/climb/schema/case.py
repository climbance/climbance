"""What decides whether a solution to a generated problem is correct."""

from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from climb.schema.provenance import MachineProvenance

# what a case's arguments and return are made of: what JSON can carry
type Json = None | bool | int | float | str | list[Json] | dict[str, Json]

# the most a wrong case's returned JSON may weigh and still be kept: a 1 MiB
# case answered wrong on every submission would grow the log by that each time
RETURNED_KEPT = 64 * 1024


class ExpectedSource(StrEnum):
    """Which solution computed a case's expected output. Not `SolutionRole`
    under another name: it answers how strong the case is."""

    REFERENCE = "reference"
    CANONICAL = "canonical"


@dataclass(frozen=True)
class Tolerance:
    """How far a returned number may sit from the expected one and still
    pass, as `math.isclose` reads its two bounds."""

    absolute: float
    relative: float


class Tolerant(BaseModel):
    """A case's two bounds, flat so a table stores them as columns. Both zero
    is JSON equality, as `api/runner.md` gives."""

    absolute_tolerance: float = Field(default=0.0, ge=0, allow_inf_nan=False)
    relative_tolerance: float = Field(default=0.0, ge=0, allow_inf_nan=False)

    @property
    def tolerance(self) -> Tolerance | None:
        if not self.absolute_tolerance and not self.relative_tolerance:
            return None
        return Tolerance(self.absolute_tolerance, self.relative_tolerance)


class TestCase(MachineProvenance, Tolerant):
    """One case of a generated problem's set. The provenance is the proposing
    call's rather than the problem's — `cli/generation/test-cases.md` gives
    why."""

    id: str
    problem_id: str = Field(min_length=1)
    args: list[Any] = Field(default_factory=list[Any])  # positional; empty is legal
    expected: Any  # required: `None` is a value a solution may return, so absence cannot stand in
    expected_from: ExpectedSource  # required; `mint.case` carries the rule
    # `0` is the set written with the statement; absent is a case no round won
    # and the statement did not write, today the separating one
    round: int | None = Field(ge=0)
    # how many times `solve` is called on these arguments, the cap covering the
    # sum. Above one on a separating case the search could not reach by size
    repeats: int = Field(default=1, ge=1)

    @model_validator(mode="after")
    def _provenance_required(self) -> TestCase:
        """A model proposed every case's arguments, so there is no user arm."""
        self.check_provenance(True)
        return self


class CaseOutcome(StrEnum):
    PASSED = "passed"
    WRONG = "wrong"  # returned something other than the expected value
    TIMEOUT = "timeout"  # exceeded the wall-clock cap
    CRASHED = "crashed"  # raised rather than returning


class CaseRule(StrEnum):
    """Which comparison decided a returned value: `api/runner.md`."""

    EQUAL = "equal"  # JSON equality
    CLOSE = "close"  # within the case's tolerance
    UNORDERED = "unordered"  # JSON equality after the top level is sorted
    UNORDERED_CLOSE = "unordered_close"


class CaseResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    case_id: str = Field(min_length=1)
    outcome: CaseOutcome
    elapsed_ms: int | None = Field(default=None, ge=0)  # absent where the child measured nothing
    error: str | None = None  # what raised, on a crash; absent on one run before it was kept
    # the JSON a wrong case returned, so a verdict reads back whole. Absent past
    # `RETURNED_KEPT` and on runs before it was kept
    returned: str | None = None
    # absent where no value was compared, and on runs before it was kept
    rule: CaseRule | None = None

    @model_validator(mode="after")
    def _a_case_that_yielded_a_value_was_timed(self) -> CaseResult:
        """Rejects a `PASSED` or `WRONG` case that carries no measurement."""
        if self.outcome in (CaseOutcome.PASSED, CaseOutcome.WRONG) and self.elapsed_ms is None:
            raise ValueError(f"a {self.outcome} case carries the elapsed_ms the child measured")
        return self

    @model_validator(mode="after")
    def _only_a_crash_names_an_error(self) -> CaseResult:
        if self.error is not None and self.outcome is not CaseOutcome.CRASHED:
            raise ValueError(f"a {self.outcome} case raised nothing, so it names no error")
        return self

    @model_validator(mode="after")
    def _only_a_wrong_case_keeps_its_return(self) -> CaseResult:
        if self.returned is not None and self.outcome is not CaseOutcome.WRONG:
            raise ValueError(f"a {self.outcome} case keeps no returned value")
        return self

    @model_validator(mode="after")
    def _only_a_compared_case_names_its_rule(self) -> CaseResult:
        if self.rule is not None and self.outcome not in (CaseOutcome.PASSED, CaseOutcome.WRONG):
            raise ValueError(f"a {self.outcome} case compared nothing, so it names no rule")
        return self


def severest(outcomes: Iterable[CaseOutcome]) -> CaseOutcome | None:
    """How a set of cases went as a whole. `None` where no case was run."""
    seen = list(outcomes)
    if not seen:
        return None
    for outcome in (CaseOutcome.CRASHED, CaseOutcome.WRONG, CaseOutcome.TIMEOUT):
        if outcome in seen:
            return outcome
    return CaseOutcome.PASSED

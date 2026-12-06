from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from climb.schema.case import CaseOutcome, CaseRule


class ReferenceOutcome(StrEnum):
    """How the reference solution answered a test run's own case."""

    RETURNED = "returned"
    TIMEOUT = "timeout"
    CRASHED = "crashed"


class TestRunCase(BaseModel):
    """One case of a test run: a sample run unedited, or arguments the user
    typed, decided by the reference solution's value: `api/submission.md`."""

    case_id: str | None = None  # the sample's, where its arguments ran unedited
    args: list[Any]
    expected: Any = None  # the sample's, or the reference's value where it returned
    reference: ReferenceOutcome | None = None  # absent on a sample
    reference_error: str | None = None
    # absent where the code returned and the reference gave nothing to compare
    outcome: CaseOutcome | None
    elapsed_ms: int | None = Field(default=None, ge=0)
    error: str | None = None  # on a crash alone
    returned: str | None = None  # JSON, where the code returned and did not pass
    rule: CaseRule | None = None

    @model_validator(mode="after")
    def _consistent(self) -> TestRunCase:
        if (self.case_id is None) == (self.reference is None):
            raise ValueError("a case is a sample or an own case, exactly one")
        if self.reference_error is not None and self.reference is not ReferenceOutcome.CRASHED:
            raise ValueError("only a crashed reference names an error")
        if self.outcome is None and self.reference in (None, ReferenceOutcome.RETURNED):
            raise ValueError("a case with an expected value is decided")
        if self.error is not None and self.outcome is not CaseOutcome.CRASHED:
            raise ValueError("only a crash names an error")
        return self


class TestRun(BaseModel):
    """Code run on the cases the user chose, minting no attempt:
    `api/submission.md`."""

    id: str
    created_at: datetime
    user_id: str = Field(min_length=1)
    problem_id: str = Field(min_length=1)
    # a stored sitting's, on a test run before the derived rule
    sitting_id: str | None = Field(default=None, min_length=1)
    timer_id: str | None = Field(default=None, min_length=1)
    code: str
    cap_ms: int = Field(gt=0)
    runner: str = Field(min_length=1)
    cases: list[TestRunCase] = Field(min_length=1)


class TestRunHead(BaseModel):
    """A test run without its cases: what the sittings are derived from."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    problem_id: str
    sitting_id: str | None = None
    timer_id: str | None = None


__all__ = ["ReferenceOutcome", "TestRun", "TestRunCase", "TestRunHead"]

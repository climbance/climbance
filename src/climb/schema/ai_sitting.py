"""A learner's sitting on an AI task, its AI attempts and their gradings:
`api/ai-sitting.md`."""

from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from climb.schema.ai_task import AISet


class AISitting(BaseModel):
    """One learner on one AI task. Revised once, when it ends."""

    id: str
    user_id: str
    ai_task_id: str
    started_at: datetime
    ended_at: datetime | None = None
    # stored, so a later change to the number moves no sitting already open
    hidden_gradings: int = Field(ge=1)

    @model_validator(mode="after")
    def _order(self) -> AISitting:
        if self.ended_at is not None and self.ended_at < self.started_at:
            raise ValueError("a sitting ends after it starts")
        return self


class AIAttempt(BaseModel):
    id: str
    user_id: str
    ai_task_id: str
    ai_sitting_id: str
    created_at: datetime
    set: AISet  # the set the learner asked to be graded on
    code: str = Field(min_length=1)


class AICaseResult(BaseModel):
    """One visible case's result. A hidden grading stores none."""

    case_id: str
    answer: list[str]
    score: float
    error: str | None = None


class AIAttemptGrading(BaseModel):
    """One harness run of one AI attempt on one set, as `AIGrading` is of one
    fixed component."""

    id: str
    ai_attempt_id: str
    created_at: datetime
    set: AISet
    score: float
    slice_scores: dict[str, float]
    under_floor: list[str]
    passed: bool
    # the component's own failure, such as an exception in `index`; it scores
    # every case wrong and counts
    error: str | None = None
    # the run answered nothing, through no fault of the component; it counts
    # against no sitting
    fault: str | None = None
    cases: list[AICaseResult] | None = None

    @model_validator(mode="after")
    def _visible_cases(self) -> AIAttemptGrading:
        if self.set is AISet.HIDDEN and self.cases is not None:
            raise ValueError("a hidden grading names no case")
        if self.fault is not None and self.passed:
            raise ValueError("a faulted grading passes nothing")
        return self


__all__ = ["AIAttempt", "AIAttemptGrading", "AICaseResult", "AISitting"]

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from climb.schema.authored import Text


class ProblemKeep(BaseModel):
    """The author's decision to keep serving a problem after reading the
    retirement requests naming it: `api/retirement-requests.md`."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    problem_id: str = Field(min_length=1)
    # why the problem stays served, read beside the requests it answers
    note: Text = Field(max_length=2000)


__all__ = ["ProblemKeep"]

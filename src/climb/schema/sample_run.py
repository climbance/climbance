from datetime import datetime

from pydantic import Field

from climb.schema.verification import Execution


class SampleRun(Execution):
    """A sitting's code run on its problem's samples, minting no attempt:
    `api/submission.md`."""

    id: str
    created_at: datetime
    user_id: str = Field(min_length=1)
    sitting_id: str = Field(min_length=1)
    code: str


__all__ = ["SampleRun"]

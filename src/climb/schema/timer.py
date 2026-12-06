"""Timed practice on one problem, started and stopped by the user.

Revised while it runs and kept once it stops. `api/sitting.md` gives why it has
no idle bound.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from climb.schema.sitting import Pause


class Untimed(BaseModel):
    """Practice on a problem with no timer and no stored sitting: its acts
    carry neither id, and the grouping reads them by the gap."""

    model_config = ConfigDict(frozen=True)

    user_id: str = Field(min_length=1)
    problem_id: str = Field(min_length=1)


class Timer(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    user_id: str = Field(min_length=1)
    problem_id: str = Field(min_length=1)
    started_at: datetime
    stopped_at: datetime | None = None  # absent while it runs
    # as a knowledge record names its device
    device: str | None = Field(default=None, min_length=1)
    pauses: list[Pause] = Field(default_factory=list[Pause])

    @property
    def paused(self) -> bool:
        return bool(self.pauses) and self.pauses[-1].until is None

    @property
    def running(self) -> bool:
        return self.stopped_at is None

    def elapsed(self, now: datetime) -> float:
        """Seconds the timer ran, every pause excluded."""
        end = self.stopped_at or now
        paused = sum(((one.until or now) - one.at).total_seconds() for one in self.pauses)
        return max(0.0, (end - self.started_at).total_seconds() - paused)

    @model_validator(mode="after")
    def _the_intervals_hold(self) -> Timer:
        """Rejects an elapsed time that would move with the moment it is
        read."""
        edge = self.started_at
        for index, one in enumerate(self.pauses):
            if one.at < edge:
                raise ValueError("a pause starts after the timer and after the pause before it")
            if one.until is None and index != len(self.pauses) - 1:
                raise ValueError("only the last pause is open")
            edge = one.until or one.at
        if self.stopped_at is None:
            return self
        if self.stopped_at < edge:
            raise ValueError("a timer stops after its last pause")
        if self.paused:
            raise ValueError("a timer stops with no pause open")
        return self

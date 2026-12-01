from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AssistantTurn(BaseModel):
    model_config = ConfigDict(frozen=True)

    call_id: str
    sitting_id: str | None = None
    ai_sitting_id: str | None = None
    message: str
    reply: str | None
    tokens: int
    created_at: datetime

    @model_validator(mode="after")
    def _one_owner(self) -> AssistantTurn:
        if (self.sitting_id is None) == (self.ai_sitting_id is None):
            raise ValueError("an assistant turn names exactly one sitting")
        return self


class Suggestion(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    call_id: str
    source_line: int = Field(gt=0)
    code: str
    flaw: str | None = None


class SuggestionAction(StrEnum):
    INSERTED = "inserted"
    RUN = "run"


class SuggestionEvent(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    suggestion_id: str
    action: SuggestionAction
    path: str | None = None
    created_at: datetime

    @model_validator(mode="after")
    def _insert_names_file(self) -> SuggestionEvent:
        if (self.path is not None) != (self.action is SuggestionAction.INSERTED):
            raise ValueError("an insertion alone names an editor file")
        return self


class SuggestionFate(StrEnum):
    REJECTED = "rejected"
    ACCEPTED = "accepted"
    RUN = "run"
    CHANGED = "changed"

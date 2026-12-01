from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AssistantTurn(BaseModel):
    model_config = ConfigDict(frozen=True)

    call_id: str
    sitting_id: str
    message: str
    reply: str | None
    tokens: int
    created_at: datetime

from datetime import datetime

from pydantic import Field, model_validator

from climb.schema.provenance import MachineProvenance


class ModelRecording(MachineProvenance):
    """One hosted generation call of an AI attempt or of a task's landing, which
    a regrade replays: `sandbox/README.md`. Its configuration is its call's."""

    id: str
    created_at: datetime
    ai_attempt_id: str | None = None
    ai_task_id: str | None = None
    # the gateway's canonical bytes for the call, which a replay is keyed on
    request: str = Field(min_length=1)
    response: str
    # the provider's count, input and output together
    tokens: int = Field(ge=0)

    @model_validator(mode="after")
    def _one_owner_and_a_call(self) -> ModelRecording:
        if (self.ai_attempt_id is None) == (self.ai_task_id is None):
            raise ValueError("a recording is an AI attempt's or a task's landing's, one of the two")
        if any(getattr(self, name) is None for name in self.PROVENANCE):
            raise ValueError("a recording carries its call's whole provenance")
        return self


__all__ = ["ModelRecording"]

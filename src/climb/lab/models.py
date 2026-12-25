"""The calls to a model a worker's code makes:
`docs/architecture/api/lab-models.md`."""

import json
from collections.abc import Callable, Coroutine
from dataclasses import dataclass
from typing import Any, Protocol

from pydantic import BaseModel, ConfigDict

from climb.calls import Reply
from climb.schema.configuration import Configuration
from climb.schema.lab import Tier

# one prompt or one reply, encoded: an output's limit too
TEXT_BYTES = 1 << 20
NO_MODELS = "This server has no models connected."


class ModelCall(BaseModel):
    """As the sandbox sent it, so `tier` may name none."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    prompt: str
    tier: str


class CallFailed(Exception):
    """Why a call brought no reply. The worker's code receives it. `reply` is
    one the model charged for all the same."""

    def __init__(self, said: str, reply: Reply | None = None) -> None:
        super().__init__(said)
        self.reply = reply


@dataclass(frozen=True)
class Asking:
    """One call as it is sent, in simulated time."""

    operation_id: str
    tier: Tier
    prompt: str
    sent: float
    due: float


class LabModels(Protocol):
    def wait(self, tier: Tier, prompt: str) -> float:
        """The call's simulated seconds, set as it is sent."""
        ...

    def configuration(self, tier: Tier) -> Configuration: ...

    async def reply(self, tier: Tier, prompt: str) -> Reply:
        """A reply with a text, or `CallFailed`."""
        ...


# a call, and the milliseconds of code before it, to the reply's text
type Answer = Callable[[ModelCall, float], Coroutine[Any, Any, str]]


# sends a call through the models, to the reply's text
type Ask = Callable[[LabModels, Asking], Coroutine[Any, Any, str]]


async def unrecorded(models: LabModels, call: Asking) -> str:
    return (await models.reply(call.tier, call.prompt)).text or ""


async def unanswered(_call: ModelCall, _elapsed_ms: float) -> str:
    raise CallFailed(NO_MODELS)


def fitting(text: str, what: str) -> str:
    if len(json.dumps(text)) > TEXT_BYTES:
        raise CallFailed(f"The {what} is over the limit of {TEXT_BYTES} bytes.")
    return text

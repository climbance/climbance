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

    @property
    def used(self) -> dict[str, int | None]:
        return used(self.reply)


class CallRefused(CallFailed):
    """A call never sent, which used nothing."""

    @property
    def used(self) -> dict[str, int | None]:
        return {"input_tokens": 0, "output_tokens": 0}


def used(reply: Reply | None) -> dict[str, int | None]:
    """The counts a worker's code receives, none where nothing reported them."""
    return {
        "input_tokens": reply and reply.input_tokens,
        "output_tokens": reply and reply.output_tokens,
    }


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


# a call, and the milliseconds of code before it, to the reply
type Answer = Callable[[ModelCall, float], Coroutine[Any, Any, Reply]]


# sends a call through the models, and says so once nothing refused it
type Ask = Callable[[LabModels, Asking, Callable[[], None]], Coroutine[Any, Any, Reply]]


async def unrecorded(models: LabModels, call: Asking, admitted: Callable[[], None]) -> Reply:
    admitted()
    return await models.reply(call.tier, call.prompt)


async def unanswered(_call: ModelCall, _elapsed_ms: float) -> Reply:
    raise CallRefused(NO_MODELS)


def too_long(text: str) -> bool:
    return len(json.dumps(text)) > TEXT_BYTES

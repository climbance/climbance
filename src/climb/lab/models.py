"""The calls to a model a worker's code makes: `docs/architecture/api/lab.md`,
A call to a model."""

import json
from collections.abc import Callable, Coroutine
from enum import StrEnum
from typing import Any, Protocol

from pydantic import BaseModel, ConfigDict

# one prompt or one reply, encoded: an output's limit too
TEXT_BYTES = 1 << 20
NO_MODELS = "The lab has no models connected yet."


class Tier(StrEnum):
    SMALL = "small"
    LARGE = "large"


class ModelCall(BaseModel):
    """As the sandbox sent it, so `tier` may name none."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    prompt: str
    tier: str


class CallFailed(Exception):
    """Why a call brought no reply. The worker's code receives it."""


class LabModels(Protocol):
    def wait(self, tier: Tier, prompt: str) -> float:
        """The call's simulated seconds, set as it is sent."""
        ...

    async def reply(self, tier: Tier, prompt: str) -> str:
        """The model's text, or `CallFailed`."""
        ...


# a call, and the milliseconds of code before it, to the reply's text
type Answer = Callable[[ModelCall, float], Coroutine[Any, Any, str]]


async def unanswered(_call: ModelCall, _elapsed_ms: float) -> str:
    raise CallFailed(NO_MODELS)


def fitting(text: str, what: str) -> str:
    if len(json.dumps(text)) > TEXT_BYTES:
        raise CallFailed(f"The {what} is over the limit of {TEXT_BYTES} bytes.")
    return text

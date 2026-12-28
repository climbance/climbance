"""The calls to a model a worker's code makes:
`docs/architecture/api/lab-models.md`."""

import json
from collections.abc import Awaitable, Callable, Coroutine
from dataclasses import dataclass
from typing import Any, Protocol

from pydantic import BaseModel, ConfigDict

from climb.calls import Reply
from climb.schema.configuration import Configuration
from climb.schema.lab import CheckStopped, Expects, Tier

# one prompt or one reply, encoded: an output's limit too
TEXT_BYTES = 1 << 20
NO_MODELS = "This server has no models connected."


class ModelCall(BaseModel):
    """As the sandbox sent it, so `tier` may name none."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    prompt: str
    tier: str
    expects: Expects | None = None

    @property
    def read(self) -> str:
        return read_by_model(self.prompt, self.expects)


def read_by_model(prompt: str, expects: Expects | None) -> str:
    """All that uses input tokens: a schema is sent beside the prompt."""
    return prompt + (json.dumps(expects) if isinstance(expects, dict) else "")


class CallFailed(Exception):
    """Why a call brought no reply. The worker's code receives it. `reply` is
    one the model charged for all the same, and `stops` why a check says
    nothing of the system after it. None where the system caused it."""

    def __init__(
        self, said: str, reply: Reply | None = None, stops: CheckStopped | None = None
    ) -> None:
        super().__init__(said)
        self.reply = reply
        self.stops = stops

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
    expects: Expects | None = None

    @property
    def read(self) -> str:
        return read_by_model(self.prompt, self.expects)


class LabModels(Protocol):
    def wait(self, tier: Tier, read: str) -> float:
        """The call's simulated seconds, by all that the model reads."""
        ...

    def configuration(self, tier: Tier) -> Configuration: ...

    async def reply(self, tier: Tier, prompt: str, expects: Expects | None = None) -> Reply:
        """A reply with a text, or `CallFailed`."""
        ...


# a call, and the milliseconds of code before it, to the reply
type Answer = Callable[[ModelCall, float], Coroutine[Any, Any, Reply]]


# hears whether a reply matched its class, and otherwise why not
type Checked = Callable[[str | None], Awaitable[None]]


# sends a call through the models, and says so once nothing refused it
type Ask = Callable[[LabModels, Asking, Callable[[], None]], Coroutine[Any, Any, Reply]]


async def unrecorded(models: LabModels, call: Asking, admitted: Callable[[], None]) -> Reply:
    admitted()
    return await replied(models, call)


async def replied(models: LabModels, call: Asking) -> Reply:
    """The reply, which parses where the call asked for JSON. Whether it matches
    a class is the sandbox's to say, since the class is there alone."""
    reply = await models.reply(call.tier, call.prompt, call.expects)
    if call.expects is not None and (fault := json_fault(reply.text or "")):
        raise CallFailed(fault, reply)
    return reply


def json_fault(text: str) -> str | None:
    try:
        json.loads(text, parse_constant=_refused)
    except RecursionError:
        return "The reply is JSON nested too deep to read."
    except ValueError as fault:
        if text.lstrip()[:1] in ("{", "["):
            return f"The reply is not valid JSON: {fault}."
        return "Expected JSON, received text."
    return None


def _refused(constant: str) -> None:
    raise ValueError(f"{constant} is no JSON value")


async def unheard(_said: str | None) -> None: ...


# hears each call that failed
type Failed = Callable[[CallFailed], None]


async def unanswered(_call: ModelCall, _elapsed_ms: float) -> Reply:
    raise CallRefused(NO_MODELS, stops=CheckStopped.NO_MODELS)


def too_long(text: str) -> bool:
    return len(json.dumps(text)) > TEXT_BYTES

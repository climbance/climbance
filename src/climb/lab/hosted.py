"""The hosted model of each tier: `docs/architecture/api/lab-models.md`."""

import asyncio
import logging
import re
from collections.abc import Awaitable
from dataclasses import dataclass
from typing import Any, Protocol

from climb.calls import Reply
from climb.calls.openrouter import status
from climb.lab.models import CallFailed
from climb.schema.configuration import Configuration
from climb.schema.lab import CheckStopped, Expects, Tier

# one call in real time, its retries included
CALL_SECONDS = 60.0
# the pauses between tries, short enough for that limit
BACKOFF = (1.0, 3.0, 8.0)
# a reply and the thinking before it
REPLY_TOKENS = 4000
# the characters at the end of a cut JSON reply that show it ran on in blanks
BLANK = 200

# what a provider says of a prompt longer than its model reads, beside the 400
TOO_LONG = re.compile(r"context.{0,20}(length|window|limit)|too (long|large|many tokens)", re.I)

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Credits:
    """The rate for 1,000 tokens."""

    input: int
    output: int


@dataclass(frozen=True)
class Hosted:
    """`seconds`, and `per_thousand` characters of prompt, make the simulated
    wait."""

    configuration: Configuration
    seconds: float
    per_thousand: float
    credits: Credits


# measured: `docs/architecture/api/lab-models.md`, The models
MODELS = {
    Tier.SMALL: Hosted(
        Configuration(
            model="openai/gpt-oss-120b", effort="low", pin="coreweave/fp4", temperature=0
        ),
        seconds=4.0,
        per_thousand=0.025,
        credits=Credits(input=1, output=6),
    ),
    # it takes no temperature, and a request naming one reaches no endpoint
    Tier.LARGE: Hosted(
        Configuration(model="mistralai/mistral-5-flash", effort="low", pin="mistral/zdr"),
        seconds=7.5,
        per_thousand=0.005,
        credits=Credits(input=7, output=20),
    ),
}


class Transport(Protocol):
    """`climb.calls.openrouter.AsyncOpenRouter`, called without a system
    prompt."""

    def __call__(
        self,
        *,
        system: None,
        content: str,
        model: str,
        effort: str,
        pin: str,
        temperature: float | None,
        max_tokens: int,
        schema: dict[str, Any] | None = None,
        name: str = ...,
        json_object: bool = False,
    ) -> Awaitable[Reply]: ...


class HostedModels:
    def __init__(self, transport: Transport) -> None:
        self._transport = transport

    def wait(self, tier: Tier, read: str) -> float:
        model = MODELS[tier]
        return round(model.seconds + model.per_thousand * len(read) / 1000, 1)

    def configuration(self, tier: Tier) -> Configuration:
        return MODELS[tier].configuration

    async def reply(self, tier: Tier, prompt: str, expects: Expects | None = None) -> Reply:
        """`CallFailed` says what the learner can act on. The provider's own
        words can hold details of the account, so they go to the log."""
        named: dict[str, Any] = MODELS[tier].configuration.model_dump()
        if expects is True:
            named["json_object"] = True
        elif expects is not None:
            named |= {"schema": expects, "name": "reply"}
        limit = asyncio.timeout(CALL_SECONDS)
        try:
            async with limit:
                # the learner's prompt alone: nothing reaches a model unseen
                reply = await self._transport(
                    system=None, content=prompt, max_tokens=REPLY_TOKENS, **named
                )
        except Exception as fault:
            logger.warning("a lab call to the %s model failed: %r", tier, fault)
            if limit.expired():
                said = f"The {tier} model did not reply within {CALL_SECONDS:g} seconds."
                raise CallFailed(said, stops=CheckStopped.PROVIDER) from fault
            raise _failed(tier, fault, expects) from fault
        if reply.stop_reason == "length":
            if expects is not None and _ran_blank(reply.text or ""):
                raise CallFailed(_blank(tier, expects), reply)
            raise CallFailed(
                f"The {tier} model's reply was cut off at {REPLY_TOKENS} tokens, "
                "its thinking included.",
                reply,
            )
        if not reply.text or not reply.text.strip():
            raise CallFailed(f"The {tier} model returned an empty reply.", reply)
        return reply


def _ran_blank(text: str) -> bool:
    return len(text) - len(text.rstrip()) >= BLANK


def _blank(tier: Tier, expects: Expects) -> str:
    advice = (
        "Say in the prompt which JSON to write."
        if expects is True
        else "This can happen when a field takes only text and the model wants to write a number. "
        "Give the field a number type, or ask for the value in quotes."
    )
    return (
        f"The {tier} model wrote blank space in its JSON until it was cut off "
        f"at {REPLY_TOKENS} tokens. {advice}"
    )


def _failed(tier: Tier, fault: Exception, expects: Expects | None) -> CallFailed:
    code = status(fault)
    if code in (400, 413) and TOO_LONG.search(str(fault)):
        return CallFailed(f"The prompt is too long for the {tier} model.")
    if code == 400 and isinstance(expects, dict):
        return CallFailed(
            f"The {tier} model's provider refused the class for the reply. Try a simpler one."
        )
    said = "model is too busy" if code == 429 else "model's provider failed"
    return CallFailed(f"The {tier} {said}. Try again later.", stops=CheckStopped.PROVIDER)

import asyncio
import logging

import pytest
from test_openrouter import NotFound, Rejected, client

from climb.api import __main__ as served
from climb.calls import OpenRouter, ProviderError, Reply
from climb.calls.openrouter import AsyncOpenRouter
from climb.lab import hosted
from climb.lab.hosted import MODELS, REPLY_TOKENS, HostedModels
from climb.lab.models import CallFailed
from climb.schema.lab import CheckStopped, Tier


class Provider:
    """Answers each call with the next of `replies`, or raises it."""

    def __init__(self, *replies: Reply | Exception, seconds: float = 0) -> None:
        self.replies, self.seconds = list(replies), seconds
        self.asked: list[dict[str, object]] = []

    async def __call__(self, **asked: object) -> Reply:
        self.asked.append(asked)
        await asyncio.sleep(self.seconds)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


@pytest.mark.parametrize(
    ("tier", "model", "pin", "temperature"),
    [
        (Tier.SMALL, "openai/gpt-oss-120b", "coreweave/fp4", 0),
        (Tier.LARGE, "mistralai/mistral-5-flash", "mistral/zdr", None),
    ],
)
async def test_each_tier_asks_its_own_pinned_model(tier, model, pin, temperature):
    provider = Provider(Reply(text="4", stop_reason="stop"))
    assert (await HostedModels(provider).reply(tier, "2 + 2?")).text == "4"
    assert provider.asked == [
        {
            "system": None,
            "content": "2 + 2?",
            "model": model,
            "effort": "low",
            "pin": pin,
            "temperature": temperature,
            "max_tokens": REPLY_TOKENS,
        }
    ]


class TooLong(Rejected):
    def __str__(self) -> str:
        return "This endpoint's maximum context length is 131072 tokens."


@pytest.mark.parametrize(
    ("reply", "said", "stops"),
    [
        (Reply(text=None, stop_reason="stop"), "returned an empty reply", None),
        (Reply(text=" \n", stop_reason="stop"), "returned an empty reply", None),
        (Reply(text=None, stop_reason="length"), "was cut off at 4000 tokens", None),
        (Reply(text="half an ans", stop_reason="length"), "was cut off at 4000 tokens", None),
        (TooLong(400), "The prompt is too long for the small model.", None),
        (Rejected(400), "provider failed", CheckStopped.PROVIDER),
        (Rejected(429), "too busy", CheckStopped.PROVIDER),
        (NotFound("No endpoints found for account a-17"), "provider failed", CheckStopped.PROVIDER),
        (ProviderError("upstream a-17", 502), "provider failed", CheckStopped.PROVIDER),
    ],
)
async def test_a_failure_says_what_happened_and_nothing_of_the_provider_s(
    reply, said, stops, caplog
):
    with caplog.at_level(logging.WARNING), pytest.raises(CallFailed, match=said) as failed:
        await HostedModels(Provider(reply)).reply(Tier.SMALL, "a")
    assert failed.value.stops is stops
    assert "a-17" not in str(failed.value)
    if isinstance(reply, Exception):
        assert repr(reply) in caplog.text


BLANK = Reply(text='{ "value":' + "  \r\n\n" * 900, stop_reason="length", output_tokens=4000)
CUT = Reply(text='{ "value": "a long ans' + " " * 20, stop_reason="length")


@pytest.mark.parametrize(
    ("reply", "expects", "said"),
    [
        (BLANK, {"type": "object"}, "blank space .* Give the field a number type"),
        (BLANK, True, "blank space .* Say in the prompt which JSON"),
        (BLANK, None, "reply was cut off at 4000 tokens"),
        (CUT, {"type": "object"}, "reply was cut off at 4000 tokens"),
        (CUT, True, "reply was cut off at 4000 tokens"),
    ],
    ids=["blank class", "blank json", "blank text", "long class", "long json"],
)
async def test_a_json_reply_that_ran_on_in_blanks_says_so(reply, expects, said):
    """Its tokens were used all the same, so the reply stays on the failure."""
    provider = Provider(reply)
    with pytest.raises(CallFailed, match=said) as failed:
        await HostedModels(provider).reply(Tier.SMALL, "a", expects)
    assert failed.value.reply is reply
    assert len(provider.asked) == 1


async def test_a_call_past_its_time_fails(monkeypatch):
    monkeypatch.setattr(hosted, "CALL_SECONDS", 0.05)
    slow = Provider(Reply(text="4"), seconds=5)
    with pytest.raises(CallFailed, match="did not reply within 0.05 seconds") as failed:
        await HostedModels(slow).reply(Tier.LARGE, "a")
    assert failed.value.stops is CheckStopped.PROVIDER


def test_the_wait_grows_with_the_prompt():
    models = HostedModels(Provider())
    for tier, model in MODELS.items():
        assert models.wait(tier, "") == model.seconds
        assert models.wait(tier, "x" * 400_000) > models.wait(tier, "x" * 4000)


async def test_a_server_connects_the_models_where_it_has_a_key(database, monkeypatch):
    """With the client's own retries off, which would outlast the call."""
    monkeypatch.setenv("OPENROUTER_API_KEY", "k")
    app = served.create_app(database)
    async with served._models(app):
        models = app.state.lab_runs.models
        transport = models._transport
        assert isinstance(transport, AsyncOpenRouter)
        assert (transport.client.max_retries, transport.backoff) == (0, hosted.BACKOFF)
        assert app.state.ai_transport.client.max_retries > 0
    assert app.state.lab_runs.models is None


async def test_a_server_without_a_key_connects_none(database, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    app = served.create_app(database)
    async with served._models(app):
        assert app.state.lab_runs.models is None


def test_a_request_without_a_system_prompt_sends_the_content_alone():
    api = client()
    OpenRouter(api)(system=None, content="c", model="m", effort="low", pin="p")
    (request,) = api.chat.completions.calls
    assert request["messages"] == [{"role": "user", "content": "c"}]


async def test_a_transport_retries_as_often_as_it_has_pauses():
    api, tries = client(), 0

    async def busy(**_: object) -> None:
        nonlocal tries
        tries += 1
        raise Rejected(429)

    api.chat.completions.create = busy
    with pytest.raises(Rejected):
        await AsyncOpenRouter(api, backoff=(0.0, 0.0))(
            system=None, content="c", model="m", effort="low", pin="p"
        )
    assert tries == 3

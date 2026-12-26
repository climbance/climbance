"""The one transport: chat completions, spoken to OpenRouter. Never fall back
to Anthropic's own compatibility layer: it ignores `response_format`, `strict`
and `reasoning_effort`, so the schema goes unenforced and the effort
dropped."""

import asyncio
import time
from abc import ABC, abstractmethod
from collections.abc import Callable, Coroutine
from dataclasses import dataclass, replace
from typing import Any, cast

from climb.calls.transport import MAX_TOKENS, ProviderError, Reply, Retry, Trace, stamp

BASE_URL = "https://openrouter.ai/api/v1"

# `require_parameters` drops a provider that cannot honour what was sent, and
# `allow_fallbacks` off fails the request rather than serving it elsewhere.
ROUTING = {"require_parameters": True, "allow_fallbacks": False}

# The effort recorded for a model asked for none; some reject the parameter.
UNSENT = "default"

# The name reaches the model, so it says what the object is: a caller names
# another where the object is no verdict.
FORMAT = "verdict"

BACKOFF = (5.0, 15.0, 30.0, 60.0)

# Worth asking again: too many requests, and the gateway failing between the
# router and whoever it picked. A rejected schema or an unset key would not be.
TRANSIENT = frozenset({429, 500, 502, 503, 504})

# The router answering that nothing serves this model right now. Its list moves
# under a pinned request, so this reports state rather than a rejected request.
# A model id that does not exist says the same, and pays the one retry.
UNROUTED = "no endpoints"


# The same failure arrives as an SDK status or as a code inside a 200,
# depending on where it happened.
def status(exc: Exception) -> int | None:
    return getattr(exc, "status_code", None) or getattr(exc, "code", None)


def transient(exc: Exception) -> bool:
    return status(exc) in TRANSIENT


def unrouted(exc: Exception) -> bool:
    return status(exc) == 404 and UNROUTED in str(exc).lower()


def failure(error: object) -> tuple[str, int | None]:
    """A provider's error body as a message and, where it gave one, a code."""
    if isinstance(error, dict):
        body = cast(dict[str, Any], error)
        return str(body.get("message") or body), body.get("code")
    return str(error or "no choices returned"), None


def extra(obj: object, name: str) -> Any:  # noqa: ANN401 - the SDK does not model it
    """A field the SDK does not model: OpenRouter's own additions arrive beside
    the typed ones."""
    value: Any = getattr(obj, name, None)
    if value is None:
        extras = cast(dict[str, Any], getattr(obj, "model_extra", None) or {})
        value = extras.get(name)
    return value


@dataclass(frozen=True)
class _Router[T](ABC):
    """A transport over an OpenAI-shaped client pointed at OpenRouter."""

    client: Any
    # Called on the requesting thread as a transient failure is waited out.
    on_retry: Callable[[Retry], None] | None = None
    # the pauses between requests, and so how many there are
    backoff: tuple[float, ...] = BACKOFF

    def __call__(
        self,
        *,
        system: str | None,
        content: str,
        model: str,
        effort: str,
        pin: str,
        temperature: float | None = None,
        schema: dict[str, Any] | None = None,
        name: str = FORMAT,
        json_object: bool = False,
        max_tokens: int = MAX_TOKENS,
    ) -> T:
        # `order` is what makes a model id resolve to one build; without it the
        # router picks among the providers carrying the model.
        body: dict[str, Any] = {"provider": {**ROUTING, "order": [pin]}}
        if effort != UNSENT:
            body["reasoning"] = {"effort": effort}

        request: dict[str, Any] = {}
        # Top level, not inside `provider`: it is the API's own parameter.
        # Omitted rather than defaulted, so a provider's own choice stays
        # visible.
        if temperature is not None:
            request["temperature"] = temperature
        if schema is not None:
            request["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": name, "strict": True, "schema": schema},
            }
        elif json_object:
            request["response_format"] = {"type": "json_object"}

        messages = [{"role": "user", "content": content}]
        if system is not None:
            messages.insert(0, {"role": "system", "content": system})
        return self.send(
            pin=pin,
            model=model,
            max_tokens=max_tokens,
            messages=messages,
            extra_body=body,
            **request,
        )

    @abstractmethod
    def send(self, *, pin: str, model: str, **request: object) -> T: ...


@dataclass
class _Attempts:
    backoff: tuple[float, ...]
    tries: int = 0
    rerouted: bool = False
    started: float = 0

    def start(self) -> None:
        self.tries += 1
        self.started = time.monotonic()

    def received(self, response: Any) -> Reply:  # noqa: ANN401 - the SDK response
        return replace(read_reply(response), requests=self.tries, request_ms=since(self.started))

    def retry(self, exc: Exception, pin: str, model: str) -> Retry:
        stamp(exc, Trace(requests=self.tries, request_ms=since(self.started)))
        if self.tries > len(self.backoff):
            raise exc
        if unrouted(exc) and not self.rerouted:
            self.rerouted = True
            pause, of = self.backoff[0], self.tries + 1
        elif transient(exc):
            pause, of = self.backoff[self.tries - 1], len(self.backoff) + 1
        else:
            raise exc
        return Retry(status(exc), model, pin, self.tries, of, pause, str(exc))


class OpenRouter(_Router[Reply]):
    def send(self, *, pin: str, model: str, **request: object) -> Reply:
        attempts = _Attempts(self.backoff)
        while True:
            attempts.start()
            try:
                return attempts.received(
                    self.client.chat.completions.create(model=model, **request)
                )
            except Exception as exc:
                retry = attempts.retry(exc, pin, model)
            if self.on_retry:
                self.on_retry(retry)
            time.sleep(retry.pause)


class AsyncOpenRouter(_Router[Coroutine[Any, Any, Reply]]):
    async def send(self, *, pin: str, model: str, **request: object) -> Reply:
        attempts = _Attempts(self.backoff)
        while True:
            attempts.start()
            try:
                response = await self.client.chat.completions.create(model=model, **request)
                return attempts.received(response)
            except Exception as exc:
                retry = attempts.retry(exc, pin, model)
            if self.on_retry:
                self.on_retry(retry)
            await asyncio.sleep(retry.pause)


def read_reply(response: Any) -> Reply:  # noqa: ANN401 - the SDK response
    choices = getattr(response, "choices", None)
    if not choices:
        # A 200 with an error and no choices: the router reporting that the
        # provider it chose failed. The body is the only place that says
        # so.
        raise ProviderError(*failure(extra(response, "error")))

    choice = choices[0]
    if choice.finish_reason == "error" and not choice.message.content:
        # The same failure with a choice around it. Read as an empty
        # verdict it would record the gateway's fault as the model
        # declining.
        raise ProviderError(*failure(extra(response, "error") or "stopped on error"))

    usage = getattr(response, "usage", None)
    return Reply(
        text=choice.message.content or None,
        reasoning=extra(choice.message, "reasoning"),
        stop_reason=choice.finish_reason,
        input_tokens=getattr(usage, "prompt_tokens", None),
        output_tokens=getattr(usage, "completion_tokens", None),
        cost=extra(usage, "cost") if usage is not None else None,
        reasoning_tokens=reasoning(usage),
        provider=extra(response, "provider"),
    )


def reasoning(usage: object) -> int | None:
    """How much of the completion was spent reasoning, where the router said it.
    Absent rather than zero: reasoning nothing and not reporting a split
    differ."""
    details = getattr(usage, "completion_tokens_details", None) if usage is not None else None
    if details is None:
        return None
    value: Any = getattr(details, "reasoning_tokens", None)
    if value is None and isinstance(details, dict):
        value = cast(dict[str, Any], details).get("reasoning_tokens")
    return value


def since(started: float) -> int:
    return round((time.monotonic() - started) * 1000)

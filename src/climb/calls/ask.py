"""Making a call and recording it, with nothing said about what it was for."""

from datetime import UTC, datetime
from hashlib import sha256
from time import monotonic
from typing import Any, Protocol

from climb.calls.transport import MAX_TOKENS, Reply, Transport, traced
from climb.caps import calls_capped
from climb.ids import new_id
from climb.schema import Call, Configuration

# Hex characters of sha256, compared only for equality; sixty-four of them
# would be carried on every line of an append-only log.
HASH_LENGTH = 12


# Hashed and stored in this form, so a stored prompt re-hashes to the prompt
# hash beside it.
def payload(system: str, content: str) -> str:
    return f"{system}\n\n---\n\n{content}"


def prompt_hash(system: str, content: str) -> str:
    return sha256(payload(system, content).encode()).hexdigest()[:HASH_LENGTH]


def recorded(**fields: object) -> Call:
    """One request's record. Minted here rather than through `mint`: the
    transport sits under the domain and reads nothing from it."""
    return Call.model_validate({"id": new_id(), "created_at": datetime.now(UTC), **fields})


class CallSink(Protocol):
    def append(self, record: Call) -> None: ...

    def made_by(self, user_id: str, since: datetime) -> int: ...


def ask(
    transport: Transport,
    log: CallSink,
    *,
    system: str,
    content: str,
    configuration: Configuration,
    schema: dict[str, Any] | None = None,
    max_tokens: int = MAX_TOKENS,
    user_id: str | None = None,
) -> tuple[Call, str | None]:
    """Send one prompt, record what happened, and return the call and its text.

    A failure is recorded before it is re-raised, keeping the message and the
    exception type but never a repr, which can carry request context. The
    schema is not part of the hash: it is built from the candidates, which
    appear verbatim in the content already. A call for a user's request is
    refused unsent past the day's cap.
    """
    if user_id is not None:
        calls_capped(lambda since: log.made_by(user_id, since), datetime.now(UTC))
    text = payload(system, content)
    hash = prompt_hash(system, content)
    model, effort, pin, temperature = (
        configuration.model,
        configuration.effort,
        configuration.pin,
        configuration.temperature,
    )
    # Monotonic: a wall clock stepping backwards would record a negative wait.
    started = monotonic()

    try:
        reply = transport(
            system=system,
            content=content,
            model=model,
            effort=effort,
            pin=pin,
            temperature=temperature,
            schema=schema,
            max_tokens=max_tokens,
        )
    except Exception as exc:
        log.append(
            recorded(
                model=model,
                effort=effort,
                prompt=text,
                prompt_hash=hash,
                pin=pin,
                temperature=temperature,
                user_id=user_id,
                error=f"{type(exc).__name__}: {exc}",
                elapsed_ms=elapsed(started),
                **failed(exc),
            )
        )
        raise

    call = recorded(
        model=model,
        effort=effort,
        prompt=text,
        prompt_hash=hash,
        pin=pin,
        temperature=temperature,
        user_id=user_id,
        # No text is a refusal or a cut-short answer, recorded as the failure
        # it is rather than as an empty verdict.
        response=reply.text,
        error=None if reply.text is not None else f"no verdict: {reply.stop_reason}",
        reasoning=reply.reasoning,
        stop_reason=reply.stop_reason,
        input_tokens=reply.input_tokens,
        output_tokens=reply.output_tokens,
        cost=reply.cost,
        reasoning_tokens=reply.reasoning_tokens,
        provider=reply.provider,
        elapsed_ms=elapsed(started),
        request_ms=reply.request_ms,
        requests=reply.requests,
    )
    log.append(call)
    return call, reply.text


def failed(exc: Exception) -> dict[str, int]:
    """What the transport stamped, or nothing where it never retried."""
    trace = traced(exc)
    return {} if trace is None else {"requests": trace.requests, "request_ms": trace.request_ms}


def elapsed(started: float) -> int:
    return round((monotonic() - started) * 1000)


__all__ = ["HASH_LENGTH", "Reply", "Transport", "ask", "payload", "prompt_hash"]

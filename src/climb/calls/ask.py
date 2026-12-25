"""Making a call and recording it, with nothing said about what it was for."""

from dataclasses import asdict
from datetime import UTC, datetime
from hashlib import sha256
from time import monotonic
from typing import Any, Protocol

from climb.calls.transport import MAX_TOKENS, Reply, Transport, traced
from climb.ids import new_id
from climb.schema import Call, Configuration

# Hex characters of sha256, compared only for equality; sixty-four of them
# would be carried on every line of an append-only log.
HASH_LENGTH = 12


# Hashed and stored in this form, so a stored prompt re-hashes to the prompt
# hash beside it.
def payload(system: str | None, content: str) -> str:
    return content if system is None else f"{system}\n\n---\n\n{content}"


def prompt_hash(system: str | None, content: str) -> str:
    return sha256(payload(system, content).encode()).hexdigest()[:HASH_LENGTH]


def recorded(**fields: object) -> Call:
    """One request's record. Minted here rather than through `mint`: the
    transport sits under the domain and reads nothing from it."""
    return Call.model_validate({"id": new_id(), "created_at": datetime.now(UTC), **fields})


class CallSink(Protocol):
    def append(self, record: Call) -> None: ...


def ask(
    transport: Transport,
    log: CallSink,
    *,
    system: str,
    content: str,
    configuration: Configuration,
    schema: dict[str, Any] | None = None,
    max_tokens: int = MAX_TOKENS,
) -> tuple[Call, str | None]:
    """Send one prompt, record what happened, and return the call and its text.

    A failure is recorded before it is re-raised, keeping the message and the
    exception type but never a repr, which can carry request context. The
    schema is not part of the hash: it is built from the candidates, which
    appear verbatim in the content already.
    """
    # Monotonic: a wall clock stepping backwards would record a negative wait.
    started = monotonic()

    try:
        reply = transport(
            system=system,
            content=content,
            model=configuration.model,
            effort=configuration.effort,
            pin=configuration.pin,
            temperature=configuration.temperature,
            schema=schema,
            max_tokens=max_tokens,
        )
    except Exception as exc:
        log.append(call_result(system, content, configuration, None, started, exc))
        raise

    call = call_result(system, content, configuration, None, started, reply)
    log.append(call)
    return call, reply.text


def call_result(
    system: str,
    content: str,
    configuration: Configuration,
    user_id: str | None,
    started: float,
    outcome: Reply | BaseException,
) -> Call:
    return recorded(**asked(system, content, configuration, user_id), **finished(started, outcome))


def asked(
    system: str | None, content: str, configuration: Configuration, user_id: str | None
) -> dict[str, Any]:
    """A call's fields known as it is sent."""
    return {
        **configuration.model_dump(),
        "prompt": payload(system, content),
        "prompt_hash": prompt_hash(system, content),
        "user_id": user_id,
    }


def finished(started: float, outcome: Reply | BaseException) -> dict[str, Any]:
    """A call's fields known once it was answered or failed."""
    if isinstance(outcome, BaseException):
        trace = failed(outcome) if isinstance(outcome, Exception) else {}
        said = f"{type(outcome).__name__}: {outcome}"
        return {"elapsed_ms": elapsed(started), "error": said, **trace}
    fields = asdict(outcome)
    text = fields.pop("text")
    return {
        **fields,
        "elapsed_ms": elapsed(started),
        # No text is a refusal or a cut-short answer, recorded as the failure
        # it is rather than as an empty verdict.
        "response": text,
        "error": None if text is not None else f"no verdict: {outcome.stop_reason}",
    }


def failed(exc: Exception) -> dict[str, int]:
    """What the transport stamped, or nothing where it never retried."""
    trace = traced(exc)
    return {} if trace is None else {"requests": trace.requests, "request_ms": trace.request_ms}


def elapsed(started: float) -> int:
    return round((monotonic() - started) * 1000)


__all__ = ["HASH_LENGTH", "Reply", "Transport", "ask", "payload", "prompt_hash"]

import asyncio
import json
from collections.abc import Awaitable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func
from sqlalchemy.dialects.postgresql import insert

from climb.assistant_reply import suggestions_in
from climb.calls.ask import call_result
from climb.calls.store import CallLog
from climb.calls.transport import Reply, Transport
from climb.caps import ASSISTANT_CAPS, capped
from climb.ids import new_id
from climb.log.assistant import append_turn, turns_since
from climb.log.assistant.table import assistant_requests
from climb.log.users import lock_user
from climb.schema import Configuration
from climb.schema.assistant import AssistantTurn
from climb.sitting import Refused
from climb.storage import Database

BUDGET = 40_000
MAX_REPLY = 2_000
CONFIGURATION = Configuration(
    model="deepseek/deepseek-v4.1-flash-1017",
    pin="baidu/fp8",
    effort="none",
)
SYSTEM = (
    "You are a coding assistant in an algorithms practice session. Help with the learner's "
    "question using the statement and current editor files. Explain your reasoning concisely "
    "and provide code when requested. The learner will run and submit code separately."
)


# A crashed worker's reservation can be reclaimed after the call deadline.
MODEL_TIMEOUT = timedelta(minutes=10)
RESERVATION_TIME = MODEL_TIMEOUT + timedelta(minutes=1)


@dataclass(frozen=True)
class PendingTurn:
    request_id: str
    sitting_id: str
    user_id: str
    message: str
    content: str
    input_bound: int


def reserve(
    root: Database,
    sitting_id: str,
    user_id: str,
    *,
    statement: str,
    signature: str | None,
    files: dict[str, str],
    message: str,
    earlier: list[AssistantTurn],
) -> PendingTurn:
    content = json.dumps(
        {
            "statement": statement,
            "signature": signature,
            "editor_files": files,
            "earlier_turns": [
                {"message": turn.message, "reply": turn.reply}
                for turn in earlier
                if turn.reply is not None
            ],
            "message": message,
        },
        ensure_ascii=False,
    )
    # The byte tokenizer cannot emit more tokens than input bytes.
    # Reserve the chat wrapper and the full reply before sending.
    input_bound = len(SYSTEM.encode()) + len(content.encode()) + 256
    if sum(turn.tokens for turn in earlier) + input_bound + MAX_REPLY > BUDGET:
        raise Refused("This sitting has reached its assistant token budget.")
    request_id = new_id()
    with root.begin() as conn:
        claim = insert(assistant_requests).values(
            user_id=user_id,
            request_id=request_id,
            expires_at=func.clock_timestamp() + RESERVATION_TIME,
        )
        claimed = conn.execute(
            claim.on_conflict_do_update(
                index_elements=[assistant_requests.c.user_id],
                set_={"request_id": request_id, "expires_at": claim.excluded.expires_at},
                where=assistant_requests.c.expires_at <= func.clock_timestamp(),
            ).returning(assistant_requests.c.request_id)
        ).scalar_one_or_none()
        if claimed is None:
            raise Refused("An assistant request is already running.")
    capped(
        lambda since: turns_since(root, user_id, since),
        datetime.now(UTC),
        "assistant messages",
        ASSISTANT_CAPS,
    )
    return PendingTurn(request_id, sitting_id, user_id, message, content, input_bound)


async def answer(transport: Transport[Awaitable[Reply]], pending: PendingTurn) -> Reply:
    async with asyncio.timeout(MODEL_TIMEOUT.total_seconds()):
        return await transport(
            system=SYSTEM,
            content=pending.content,
            model=CONFIGURATION.model,
            effort=CONFIGURATION.effort,
            pin=CONFIGURATION.pin,
            temperature=CONFIGURATION.temperature,
            schema=None,
            max_tokens=MAX_REPLY,
        )


def finish(
    root: Database, pending: PendingTurn, started: float, outcome: Reply | BaseException
) -> AssistantTurn:
    call = call_result(SYSTEM, pending.content, CONFIGURATION, pending.user_id, started, outcome)
    turn = AssistantTurn(
        call_id=call.id,
        sitting_id=pending.sitting_id,
        message=pending.message,
        reply=call.response,
        tokens=(call.input_tokens if call.input_tokens is not None else pending.input_bound)
        + (call.output_tokens if call.output_tokens is not None else MAX_REPLY),
        created_at=call.created_at,
    )
    with root.transaction(), root.begin() as conn:
        lock_user(conn, pending.user_id)
        if not release(root, pending.user_id, pending.request_id):
            raise Refused("This assistant request has expired.")
        CallLog(root).append(call)
        append_turn(root, turn, suggestions_in(call.id, turn.reply))
    return turn


def release(root: Database, user_id: str, request_id: str) -> bool:
    with root.begin() as conn:
        removed = conn.execute(
            delete(assistant_requests).where(
                assistant_requests.c.user_id == user_id,
                assistant_requests.c.request_id == request_id,
            )
        )
        return removed.rowcount == 1

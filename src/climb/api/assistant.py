import asyncio
from datetime import UTC, datetime
from time import monotonic
from typing import Annotated, Literal

from anyio import CancelScope
from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, JsonValue, StringConstraints

from climb.api.context import Feature, Root, UserId, switched_on
from climb.assistant import PendingTurn, answer, finish, release, reserve
from climb.calls import Reply
from climb.log import AttemptLog, Faulted, SittingStore
from climb.log.assistant import (
    events_for,
    insert_suggestion,
    record_run_events,
    reserve_run,
    suggestion_in,
    suggestions_for,
    turns,
)
from climb.log.assistant.table import assistant_turns
from climb.log.run_faults import admit_run
from climb.log.users import lock_user
from climb.problems import ProblemStore
from climb.runner import RunnerError, RunOutcome, run_async
from climb.schema import RunKind
from climb.schema.assistant import AssistantTurn, Suggestion, SuggestionEvent, SuggestionFate
from climb.schema.sitting import Assistance, Sitting
from climb.sitting import DRILL_CAP_MS, Missing, Refused, over
from climb.statement import signed
from climb.storage import Database
from climb.suggestion_fate import fate

router = APIRouter(dependencies=[switched_on(Feature.ASSISTANT)])


class Message(BaseModel):
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8_000)
    ]
    files: dict[str, str] = Field(max_length=32)


class CustomRun(BaseModel):
    code: str = Field(max_length=65_536)
    args: list[JsonValue]


class RunReading(BaseModel):
    outcome: RunOutcome
    value: JsonValue = None
    error: str | None = None


class InsertSuggestion(BaseModel):
    path: Literal["solve.py"]


class SuggestionReading(Suggestion):
    fate: SuggestionFate | None = None


def _owned(root: Database, sitting_id: str, user_id: str, *, lock: bool = False) -> Sitting:
    one = SittingStore(root).get(sitting_id, lock=lock)
    if one is None or one.user_id != user_id:
        raise Missing(f"no sitting {sitting_id}")
    if one.assistance is not Assistance.ASSISTED:
        raise Refused("This sitting has no live assistant.")

    return one


def _active(root: Database, sitting_id: str, user_id: str, at: datetime) -> Sitting:
    one = _owned(root, sitting_id, user_id, lock=True)
    if over(one, at):
        raise Refused("This sitting has ended.")
    return SittingStore(root).touch(one, at)


@router.get("/sittings/{sitting_id}/assistant")
def conversation(root: Root, user_id: UserId, sitting_id: str) -> list[AssistantTurn]:
    _owned(root, sitting_id, user_id)
    return turns(root, sitting_id)


def _prepare(root: Database, user_id: str, sitting_id: str, body: Message) -> PendingTurn:
    with root.transaction(), root.begin() as conn:
        lock_user(conn, user_id)
        seated = _active(root, sitting_id, user_id, datetime.now(UTC))
        problem = ProblemStore(root).get(seated.problem_id)
        if problem is None or not problem.served:
            raise Refused("This problem is unavailable.")
        statement, signature = signed(problem.statement)
        return reserve(
            root,
            sitting_id,
            user_id,
            statement=statement,
            signature=signature,
            files=body.files,
            message=body.message,
            earlier=turns(root, sitting_id),
        )


@router.post("/sittings/{sitting_id}/assistant")
async def ask_assistant(
    root: Root, user_id: UserId, sitting_id: str, request: Request, body: Message
) -> AssistantTurn:
    transport = request.app.state.ai_transport
    if transport is None:
        raise HTTPException(503, "The assistant is unavailable.")
    admission = asyncio.create_task(run_in_threadpool(_prepare, root, user_id, sitting_id, body))
    try:
        pending = await asyncio.shield(admission)
    except asyncio.CancelledError:
        # shielded: the middleware cancels a left route again at each await
        with CancelScope(shield=True):
            pending = await admission
            await run_in_threadpool(release, root, user_id, pending.request_id)
        raise
    started = monotonic()
    outcome: Reply | BaseException
    try:
        outcome = await answer(transport, pending)
    except (asyncio.CancelledError, Exception) as exc:
        outcome = exc
    storing = asyncio.create_task(run_in_threadpool(finish, root, pending, started, outcome))
    with CancelScope(shield=True):
        await asyncio.wait({storing})
        if storing.exception() is not None:
            await run_in_threadpool(release, root, user_id, pending.request_id)
    turn = storing.result()
    if isinstance(outcome, asyncio.CancelledError):
        raise outcome
    if turn.reply is None:
        raise HTTPException(503, "The assistant did not answer. You can continue the sitting.")
    return turn


@router.get("/sittings/{sitting_id}/suggestions")
def suggestions(root: Root, user_id: UserId, sitting_id: str) -> list[SuggestionReading]:
    sitting = _owned(root, sitting_id, user_id)
    held = suggestions_for(root, *(one.call_id for one in turns(root, sitting_id)))
    if not over(sitting, datetime.now(UTC)):
        return [SuggestionReading(**one.model_dump()) for one in held]
    attempts = AttemptLog(root).attempts(user_id, sitting_id=sitting_id)
    submitted = [
        (one.finished_at, {"solve.py": one.code or ""})
        for one in sorted(attempts, key=lambda one: one.finished_at)
    ]
    by_suggestion: dict[str, list[SuggestionEvent]] = {}
    for event in events_for(root, *(one.id for one in held)):
        by_suggestion.setdefault(event.suggestion_id, []).append(event)
    return [
        SuggestionReading(
            **one.model_dump(), fate=fate(one, by_suggestion.get(one.id, []), submitted)
        )
        for one in held
    ]


@router.post("/sittings/{sitting_id}/suggestions/{suggestion_id}/insert")
def inserting(
    root: Root, user_id: UserId, sitting_id: str, suggestion_id: str, body: InsertSuggestion
) -> Suggestion:
    with root.transaction(), root.begin() as conn:
        lock_user(conn, user_id)
        at = datetime.now(UTC)
        _active(root, sitting_id, user_id, at)
        one = suggestion_in(root, suggestion_id, assistant_turns.c.sitting_id == sitting_id)
        if one is None:
            raise Missing(f"no suggestion {suggestion_id}")
        if not one.code:
            raise Refused("This suggestion has no code to insert.")
        insert_suggestion(root, one, body.path, at)
    return one


def _admit_run(root: Database, sitting_id: str, user_id: str) -> None:
    with root.transaction(), root.begin() as conn:
        lock_user(conn, user_id)
        at = datetime.now(UTC)
        _active(root, sitting_id, user_id, at)
        admit_run(root, user_id, RunKind.SUBMISSION, at)
        reserve_run(root, sitting_id, at)
        record_run_events(root, assistant_turns.c.sitting_id == sitting_id, at)


@router.post("/sittings/{sitting_id}/runs")
async def custom_run(root: Root, user_id: UserId, sitting_id: str, body: CustomRun) -> RunReading:
    await run_in_threadpool(_admit_run, root, sitting_id, user_id)
    try:
        (ran,) = await run_async(body.code, [body.args], cap_ms=DRILL_CAP_MS)
    except RunnerError as error:
        raise Faulted("the sandbox failed on this run, and the run still counts") from error
    return RunReading(outcome=ran.outcome, value=ran.value, error=ran.error)

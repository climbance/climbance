from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, JsonValue, StringConstraints
from sqlalchemy import text

from climb.api.context import Root, UserId
from climb.assistant import answer
from climb.log import AttemptLog, Faulted, SittingStore
from climb.log.assistant import reserve_run, turns
from climb.problems import ProblemStore
from climb.runner import RunnerError, RunOutcome, run_async
from climb.schema.assistant import AssistantTurn
from climb.schema.sitting import Assistance, Sitting
from climb.sitting import DRILL_CAP_MS, Missing, Refused, over, submissions_capped
from climb.statement import signed
from climb.storage import Database

router = APIRouter()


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


def _owned(root: Database, sitting_id: str, user_id: str) -> Sitting:
    one = SittingStore(root).get(sitting_id)
    if one is None or one.user_id != user_id:
        raise Missing(f"no sitting {sitting_id}")
    if one.assistance is not Assistance.ASSISTED:
        raise Refused("This sitting has no live assistant.")

    return one


def _active(root: Database, sitting_id: str, user_id: str, at: datetime) -> Sitting:
    one = _owned(root, sitting_id, user_id)
    if over(one, at):
        raise Refused("This sitting has ended.")
    return one


@router.get("/sittings/{sitting_id}/assistant")
def conversation(root: Root, user_id: UserId, sitting_id: str) -> list[AssistantTurn]:
    _owned(root, sitting_id, user_id)
    return turns(root, sitting_id)


@router.post("/sittings/{sitting_id}/assistant")
def ask_assistant(
    root: Root, user_id: UserId, sitting_id: str, request: Request, body: Message
) -> AssistantTurn:
    transport = request.app.state.ai_transport
    if transport is None:
        raise HTTPException(503, "The assistant is unavailable.")
    with root.transaction(), root.begin() as conn:
        locked = conn.execute(
            text("SELECT pg_try_advisory_xact_lock(hashtext(:owner), 1)"), {"owner": user_id}
        ).scalar_one()
        if not locked:
            raise Refused("An assistant request is already running.")
        seated = _active(root, sitting_id, user_id, datetime.now(UTC))
        problem = ProblemStore(root).get(seated.problem_id)
        if problem is None or not problem.served:
            raise Refused("This problem is unavailable.")
        statement, signature = signed(problem.statement)
        turn = answer(
            root,
            transport,
            sitting_id,
            user_id,
            statement=statement,
            signature=signature,
            files=body.files,
            message=body.message,
            earlier=turns(root, sitting_id),
        )
    if turn.reply is None:
        raise HTTPException(503, "The assistant did not answer. You can continue the sitting.")
    return turn


def _admit_run(root: Database, sitting_id: str, user_id: str) -> None:
    with root.transaction(), root.begin() as conn:
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext(:owner), 2)"), {"owner": user_id})
        at = datetime.now(UTC)
        _active(root, sitting_id, user_id, at)
        submissions_capped(AttemptLog(root), user_id, at)
        reserve_run(root, sitting_id, at)


@router.post("/sittings/{sitting_id}/runs")
async def custom_run(root: Root, user_id: UserId, sitting_id: str, body: CustomRun) -> RunReading:
    await run_in_threadpool(_admit_run, root, sitting_id, user_id)
    try:
        (ran,) = await run_async(body.code, [body.args], cap_ms=DRILL_CAP_MS)
    except RunnerError as error:
        raise Faulted("the sandbox failed on this run, and the run still counts") from error
    return RunReading(outcome=ran.outcome, value=ran.value, error=ran.error)

"""A problem's practice: its statement and running timer, the timer's
presses, and the submissions and test runs made to the problem.
`api/sitting.md`."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from climb.api.context import Root, UserId
from climb.api.writes import Submission, Testing, card_named
from climb.cases import CaseLog
from climb.log import AttemptLog, CardRunLog, TestRunLog, TimerStore
from climb.problems import ProblemStore
from climb.sitting import Carry, Served, Submitted, carry, serve
from climb.submission import Tested, practice_async, samples, test_run_async
from climb.timer import Timed, pause, resume, started, stop

router = APIRouter()


class Starting(BaseModel):
    # the device pressing, as a knowledge record names it: `api/sitting.md`
    device: str | None = Field(default=None, min_length=1)


# mints nothing: a timer starts on its own press
@router.get("/problems/{problem_id}/statement")
def statement(root: Root, user_id: UserId, problem_id: str) -> Served:
    served = serve(ProblemStore(root), TimerStore(root), problem_id, user_id=user_id)
    cases = CaseLog(root)
    return served.model_copy(
        update={"samples": samples(cases, problem_id), "cases": cases.count(problem_id)}
    )


# `card` names the card the problem was opened from: its open run bounds what
# is carried
@router.get("/problems/{problem_id}/carry")
def carried(root: Root, user_id: UserId, problem_id: str, card: str | None = None) -> Carry:
    attempts = AttemptLog(root).attempts(user_id, problem_id=problem_id)
    ran = [one for one in TestRunLog(root).heads(user_id) if one.problem_id == problem_id]
    run = CardRunLog(root).started(user_id, card_named(root, card).id) if card else None
    return carry(attempts, ran, run_started_at=run.started_at if run else None)


@router.post("/problems/{problem_id}/timer")
def timer_started(
    root: Root, user_id: UserId, problem_id: str, body: Starting | None = None
) -> Timed:
    return started(
        ProblemStore(root),
        TimerStore(root),
        problem_id,
        user_id=user_id,
        device=body.device if body else None,
    )


@router.post("/timers/{timer_id}/pause")
def timer_paused(root: Root, user_id: UserId, timer_id: str) -> Timed:
    return pause(TimerStore(root), timer_id, user_id=user_id)


@router.post("/timers/{timer_id}/resume")
def timer_resumed(root: Root, user_id: UserId, timer_id: str) -> Timed:
    return resume(TimerStore(root), timer_id, user_id=user_id)


@router.post("/timers/{timer_id}/stop")
def timer_stopped(root: Root, user_id: UserId, timer_id: str) -> Timed:
    return stop(TimerStore(root), timer_id, user_id=user_id)


# async: the run waits seconds on the broker, `api/README.md`, Routes that wait
@router.post("/problems/{problem_id}/submissions")
async def submitted(root: Root, user_id: UserId, problem_id: str, body: Submission) -> Submitted:
    return await practice_async(
        ProblemStore(root),
        TimerStore(root),
        CaseLog(root),
        AttemptLog(root),
        problem_id,
        body.code,
        user_id=user_id,
        restored=body.restored,
    )


# the code on the cases the user chose, minting no attempt: `api/submission.md`
@router.post("/problems/{problem_id}/test-runs")
async def tested(root: Root, user_id: UserId, problem_id: str, body: Testing) -> Tested:
    return await test_run_async(
        ProblemStore(root),
        TimerStore(root),
        CaseLog(root),
        AttemptLog(root),
        problem_id,
        body.code,
        body.cases,
        user_id=user_id,
    )

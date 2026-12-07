"""The routes the rest of the drill loop takes: the submission, the pause, the
end, the claim and the label asked of each attempt, and the start of a card's
run."""

import json
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text

from climb.api.context import Feature, Root, UserId, allowed
from climb.api.picks import ladders_corpus, logged_problems
from climb.cards import CardStore
from climb.cases import CaseLog
from climb.grouping import held
from climb.ladder import start
from climb.log import (
    AttemptLog,
    CardRunLog,
    RecallLog,
    RecallPracticeLog,
    RetirementRequestLog,
    SittingStore,
    TestRunLog,
    TimerStore,
)
from climb.problems import ProblemStore
from climb.recall import practise, reproduce
from climb.retirement import requested
from climb.schema import (
    AttemptClaim,
    Card,
    CardRun,
    Confidence,
    FailureMode,
    Hint,
    RecallAttempt,
    RecallPractice,
    RetirementReason,
    RetirementRequest,
    SelfLabel,
    Sitting,
    Template,
)
from climb.schema.authored import Text
from climb.schema.sitting import Assistance
from climb.sitting import (
    Asked,
    Submitted,
    begin,
    claim,
    end,
    get,
    label,
    owned_attempt,
    pause,
    resume,
    start_clock,
    unclaimed,
)
from climb.solution_claims import load_problems
from climb.storage import Database
from climb.submission import (
    OWN_ARGS_BYTES,
    TEST_RUN_CASES,
    Tested,
    submit_async,
    test_run_async,
)

router = APIRouter()

# characters rather than bytes, and far above any solution: a submission past
# it starts no container
Code = Annotated[str, Field(max_length=65_536)]


class Submission(BaseModel):
    code: Code
    # the page restored an earlier solve in this sitting: `api/attempt-log.md`
    restored: bool = False


class Testing(BaseModel):
    code: Code
    # each case's positional arguments, a sample's or the user's own
    cases: list[list[Any]] = Field(min_length=1, max_length=TEST_RUN_CASES)

    @field_validator("cases")
    @classmethod
    def _light(cls, cases: list[list[Any]]) -> list[list[Any]]:
        for args in cases:
            if len(json.dumps(args).encode()) > OWN_ARGS_BYTES:
                raise ValueError(f"a case's arguments weigh at most {OWN_ARGS_BYTES} bytes")
        return cases


class Begin(BaseModel):
    # the device pressing, as a knowledge record names it: `api/sitting.md`
    device: str | None = Field(default=None, min_length=1)
    assistance: Literal["assisted"] | None = None


class Reproduction(BaseModel):
    """What the trainer sends: the form as typed, and the hints taken before
    it ran."""

    code: Code
    hints: list[Hint] = []


class Timed(BaseModel):
    """A sitting a begin, a start, a pause, a resume or an end moved, with its
    elapsed time on the engine's clock."""

    sitting: Sitting
    elapsed_sec: float | None  # none while the clock has not run


class Unclaimed(BaseModel):
    """The claim a sitting ends on: the attempts no claim answers yet with the
    modes each one's verdict leaves open, and the problem's techniques they are
    answered over."""

    techniques: list[str]
    attempts: list[Asked]


class Claim(BaseModel):
    techniques: list[str] = []
    confidence: Confidence
    declined: bool = False


class Label(BaseModel):
    """The one mode the solver picked. A skipped label sends no request."""

    mode: FailureMode


# by slug, as the card's own route is: a re-seed keeps the slug and the id is
# minted per store
@router.post("/cards/{slug}/runs")
def started(root: Root, user_id: UserId, slug: str) -> CardRun:
    store = CardStore(root)
    card = store.by_slug(slug)
    if card is None:
        raise HTTPException(status_code=404, detail=f"no card {slug}")
    attempts = AttemptLog(root).attempts(user_id)
    sat = held(root, user_id, attempts, TestRunLog(root).heads(user_id))
    problems = logged_problems(root, attempts, sat, [])
    corpus = ladders_corpus(root, [card], attempts, sat, problems, probes=True)
    return start(CardRunLog(root), card, corpus, attempts, user_id=user_id)


# by the template's authored slug, as the page's own path is: the trainer names
# the template it asks for and withholds the form alone
# async: the run waits seconds on the broker, `api/README.md`, Routes that wait
@router.post("/cards/{slug}/recall/{template_slug}")
async def recalled(
    root: Root, user_id: UserId, slug: str, template_slug: str, body: Reproduction
) -> RecallAttempt:
    card = await run_in_threadpool(card_named, root, slug)
    return await reproduce(
        RecallLog(root),
        card.id,
        _template(card, template_slug),
        body.code,
        body.hints,
        user_id=user_id,
    )


class Practice(BaseModel):
    """A form run again after its graded recall."""

    code: Code


# no hints and no review: the graded recall stands as it was, `api/recall.md`
@router.post("/cards/{slug}/recall/{template_slug}/practice")
async def practised(
    root: Root, user_id: UserId, slug: str, template_slug: str, body: Practice
) -> RecallPractice:
    card = await run_in_threadpool(card_named, root, slug)
    return await practise(
        RecallPracticeLog(root), card.id, _template(card, template_slug), body.code, user_id=user_id
    )


def card_named(root: Database, slug: str) -> Card:
    found = CardStore(root).by_slug(slug)
    if found is None:
        raise HTTPException(status_code=404, detail=f"no card {slug}")
    return found


def _template(card: Card, template_slug: str) -> Template:
    found = [one for one in card.templates if one.slug == template_slug]
    if not found:
        raise HTTPException(status_code=404, detail=f"no template {template_slug}")
    return found[0]


# the first clock press or submission on a problem: the running sitting, or a
# new one
@router.post("/problems/{problem_id}/sittings")
def begun(
    root: Root, user_id: UserId, problem_id: str, request: Request, body: Begin | None = None
) -> Timed:
    assisted = body is not None and body.assistance == "assisted"
    if assisted:
        allowed(request, user_id, Feature.ASSISTANT)
    if assisted and request.app.state.ai_transport is None:
        raise HTTPException(503, "The assistant is unavailable.")
    with root.transaction(), root.begin() as conn:
        conn.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:owner), hashtext(:problem))"),
            {"owner": user_id, "problem": problem_id},
        )
        at = datetime.now(UTC)
        one = begin(
            ProblemStore(root),
            SittingStore(root),
            problem_id,
            user_id=user_id,
            device=body.device if body else None,
            assistance=Assistance.ASSISTED if assisted else None,
            now=at,
        )
    return Timed(
        sitting=one, elapsed_sec=one.elapsed(max(at, one.last_active_at or one.started_at))
    )


class Retiring(BaseModel):
    reason: RetirementReason
    # checked as the record checks it, so a blank note answers 422, not 500
    note: Text = Field(max_length=2000)


@router.post("/problems/{problem_id}/retirement-requests", status_code=201)
def retirement_requested(
    root: Root, user_id: UserId, problem_id: str, body: Retiring
) -> RetirementRequest:
    """A request the author reads before retiring the problem by hand. No user
    retires a problem every user is served."""
    return requested(
        ProblemStore(root),
        RetirementRequestLog(root),
        problem_id,
        user_id=user_id,
        reason=body.reason,
        note=body.note,
        now=datetime.now(UTC),
    )


@router.post("/sittings/{sitting_id}/submissions")
async def submission(root: Root, user_id: UserId, sitting_id: str, body: Submission) -> Submitted:
    return await submit_async(
        SittingStore(root),
        CaseLog(root),
        AttemptLog(root),
        sitting_id,
        body.code,
        user_id=user_id,
        restored=body.restored,
    )


# a stored sitting's test run, so it groups with the sitting: `api/sitting.md`
@router.post("/sittings/{sitting_id}/test-runs")
async def sitting_tested(root: Root, user_id: UserId, sitting_id: str, body: Testing) -> Tested:
    found = SittingStore(root).get(sitting_id)
    if found is None or found.user_id != user_id:
        raise HTTPException(status_code=404, detail=f"no sitting {sitting_id}")
    return await test_run_async(
        ProblemStore(root),
        TimerStore(root),
        CaseLog(root),
        AttemptLog(root),
        found.problem_id,
        body.code,
        body.cases,
        user_id=user_id,
        stored=(SittingStore(root), sitting_id),
    )


@router.post("/sittings/{sitting_id}/start")
def clock_started(root: Root, user_id: UserId, sitting_id: str) -> Timed:
    return _timed(start_clock, root, sitting_id, user_id)


@router.post("/sittings/{sitting_id}/pause")
def paused(root: Root, user_id: UserId, sitting_id: str) -> Timed:
    return _timed(pause, root, sitting_id, user_id)


@router.post("/sittings/{sitting_id}/resume")
def resumed(root: Root, user_id: UserId, sitting_id: str) -> Timed:
    return _timed(resume, root, sitting_id, user_id)


@router.post("/sittings/{sitting_id}/end")
def ended(root: Root, user_id: UserId, sitting_id: str) -> Timed:
    return _timed(end, root, sitting_id, user_id)


@router.get("/sittings/{sitting_id}/unclaimed")
def unanswered(root: Root, user_id: UserId, sitting_id: str) -> Unclaimed:
    one = get(ProblemStore(root), SittingStore(root), sitting_id, user_id=user_id).sitting
    return Unclaimed(
        techniques=techniques_of(root, one.problem_id),
        attempts=unclaimed(AttemptLog(root), sitting_id, user_id=user_id),
    )


@router.post("/attempts/{attempt_id}/claims")
def claimed(root: Root, user_id: UserId, attempt_id: str, body: Claim) -> AttemptClaim:
    log = AttemptLog(root)
    attempt = owned_attempt(log, attempt_id, user_id=user_id)
    return claim(
        log,
        attempt_id,
        body.techniques,
        candidates=techniques_of(root, attempt.problem_id),
        user_id=user_id,
        confidence=body.confidence,
        declined=body.declined,
    )


@router.post("/attempts/{attempt_id}/labels")
def labelled(root: Root, user_id: UserId, attempt_id: str, body: Label) -> SelfLabel:
    return label(AttemptLog(root), attempt_id, body.mode, user_id=user_id)


def techniques_of(root: Database, problem_id: str) -> list[str]:
    # the derived view, which the stored problem does not carry
    (problem,) = [one for one in load_problems(root) if one.id == problem_id]
    return problem.techniques


def _timed(move: Callable[..., Sitting], root: Database, sitting_id: str, user_id: str) -> Timed:
    # one instant for the move and the reading, so a resume reports no time
    # between the two
    at = datetime.now(UTC)
    one = move(SittingStore(root), sitting_id, user_id=user_id, now=at)
    return Timed(
        sitting=one, elapsed_sec=one.elapsed(max(at, one.last_active_at or one.started_at))
    )

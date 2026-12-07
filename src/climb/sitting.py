"""One session on one problem, timed or not: what the drill loop serves, judges
and mints. `api/sitting.md` gives what the record holds and why a pause is an
interval."""

from collections.abc import Callable, Generator, Sequence
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from typing import Any

from pydantic import BaseModel, ConfigDict, ValidationError

from climb import mint
from climb.caps import capped
from climb.cases import CaseLog
from climb.grouping import GAP, DerivedSitting, derived
from climb.log import AttemptLog, RunFaultLog, SittingStore, TestRunLog, TimerStore
from climb.log.assistant import runs_since
from climb.problems import ProblemStore
from climb.schema import (
    Attempt,
    AttemptClaim,
    AttemptVerification,
    CaseOutcome,
    ClaimSource,
    Confidence,
    FailureMode,
    Pause,
    Problem,
    RunKind,
    SelfLabel,
    Sitting,
    TestCase,
    TestRunHead,
    Timer,
)
from climb.schema.sitting import Assistance
from climb.statement import signed

# the cap a sitting judges a submission under. The speedup search picks the
# separating size against it, and generation's own cap sits well above it
DRILL_CAP_MS = 2_000

# how long a sitting may go untouched before the loop ends it at the moment it
# was last touched. `api/sitting.md` gives why the ending is read-time
IDLE_MINUTES = 45


class Refused(ValueError):
    """A request the sitting's or the problem's state does not allow."""


class Missing(Refused):
    """A record the request names that the user cannot reach."""


class Failure(BaseModel):
    """The first case a submission failed, shown whole, as `flows/drill-loop.md`
    gives."""

    model_config = ConfigDict(frozen=True)

    case_id: str
    outcome: CaseOutcome
    args: list[Any]
    expected: Any
    returned: Any  # on a wrong answer alone: a crash and a timeout return nothing
    # false where a read-back found no returned value kept: `RETURNED_KEPT`
    returned_kept: bool = True
    error: str | None  # on a crash alone


class Submitted(BaseModel):
    """The attempt a submission minted, the per-case verdict behind its
    `solved`, and the stored sitting or the timer it was made on."""

    model_config = ConfigDict(frozen=True)

    attempt: Attempt
    sitting: Sitting | None = None  # a cold or an assisted sitting's
    timer: Timer | None = None
    verification: AttemptVerification
    failure: Failure | None  # none on a submission that passed every case


class _Statement(BaseModel):
    """What a solver is handed: the statement and the clock, and nothing the
    problem was written from. `elapsed_sec` is taken on the engine's clock,
    so a page counting on from it shows the number an attempt would carry."""

    model_config = ConfigDict(frozen=True)

    title: str
    statement: str  # the prose, without the signature it ends on
    signature: str | None  # the `def solve(...)` line; none where a statement ends on prose
    # each sample's arguments, which a test run starts from: `api/submission.md`
    samples: list[list[Any]] = []
    cases: int = 0  # how many cases a submission runs
    elapsed_sec: float | None  # none while no clock runs


class Served(_Statement):
    timer: Timer | None  # the problem's running timer


class Seated(_Statement):
    """A stored sitting read by its id, with its problem's statement."""

    sitting: Sitting
    # its last submission: a reopened sitting reads its verdict back
    last: Submitted | None = None


class Carry(BaseModel):
    """What the editor may open on, which `flows/drill-loop.md` gives: the last
    attempt's code where it is work in progress, and the bounds the page holds
    its own draft to."""

    model_config = ConfigDict(frozen=True)

    code: str | None  # the last attempt's code, none where it may not be carried
    at: datetime | None  # when that code was submitted
    # the page carries no draft typed in the sitting that solved once that
    # sitting is over, nor one typed before the run began
    solved_at: datetime | None
    solving_open: bool = False  # the sitting holding the last solve is not over
    solved_closes_at: datetime | None = None  # when that sitting is over
    # the last solve's code, which the page restores only on the user's press
    solved_code: str | None
    run_started_at: datetime | None


class Asked(BaseModel):
    """One attempt the loop still asks about, and the modes its verdict leaves
    open. No mode is offered where the record already answers why."""

    model_config = ConfigDict(frozen=True)

    attempt: Attempt
    modes: list[FailureMode]


def serve(
    problems: ProblemStore,
    timers: TimerStore,
    problem_id: str,
    *,
    user_id: str,
    now: datetime | None = None,
) -> Served:
    """The statement, and the problem's running timer. Serving mints
    nothing: `api/sitting.md`."""
    problem = servable(problems, problem_id)
    at = now or _clock()
    timer = timers.running(user_id, problem_id)
    prose, signature = signed(problem.statement)
    return Served(
        title=problem.title,
        statement=prose,
        signature=signature,
        timer=timer,
        elapsed_sec=timer.elapsed(at) if timer else None,
    )


def begin(
    problems: ProblemStore,
    sittings: SittingStore,
    problem_id: str,
    *,
    user_id: str,
    device: str | None = None,
    assistance: Assistance | None = None,
    now: datetime | None = None,
) -> Sitting:
    """The sitting a clock press or a submission runs in: the one running on
    the problem, or a new one minted on `device`."""
    servable(problems, problem_id)
    at = now or _clock()
    one = _live(sittings, user_id, problem_id, at)
    if one is None:
        one = mint.sitting(user_id, problem_id, at, device)
        one = Sitting.model_validate(one.model_dump() | {"assistance": assistance})
        sittings.put(one)
    elif assistance is not None and one.assistance != assistance:
        raise Refused("End the current sitting before starting an assisted sitting.")
    return one


def servable(problems: ProblemStore, problem_id: str) -> Problem:
    problem = problems.get(problem_id)
    if problem is None:
        raise Missing(f"no problem {problem_id}")
    if not problem.served:
        raise Refused(f"problem {problem_id} is {problem.status}")
    return problem


def _live(sittings: SittingStore, user_id: str, problem_id: str, at: datetime) -> Sitting | None:
    # a refresh or a second tab reaches the clock already running, rather than
    # starting a second one on the same problem
    with sittings.root.transaction():
        one = sittings.running(user_id, problem_id, lock=True)
        if one is None or _expire(sittings, one, at).ended_at is not None:
            return None
        return sittings.touch(one, at)


def get(
    problems: ProblemStore,
    sittings: SittingStore,
    sitting_id: str,
    *,
    user_id: str,
    now: datetime | None = None,
) -> Seated:
    """One of the user's sittings, ended or not, with its problem's statement.
    A reload of the page naming the sitting starts no clock."""
    with sittings.root.transaction():
        one = _owned(sittings, sitting_id, user_id)
        at = max(now or _clock(), _active(one))
        one = _expire(sittings, one, at)
        if one.ended_at is None:
            one = sittings.touch(one, at)
    # the problem as stored, retired or not: the sitting was served before
    problem = problems.get(one.problem_id)
    if problem is None:
        raise ValueError(f"sitting {sitting_id} names no stored problem {one.problem_id}")
    prose, signature = signed(problem.statement)
    return Seated(
        title=problem.title,
        statement=prose,
        signature=signature,
        sitting=one,
        elapsed_sec=one.elapsed(at),
    )


def submissions_capped(log: AttemptLog, user_id: str, at: datetime) -> None:
    faults = RunFaultLog(log.root)
    capped(
        lambda since: (
            len(log.attempts(user_id, since=since))
            + len(faults.for_user(user_id, kind=RunKind.SUBMISSION, since=since))
            + runs_since(log.root, user_id, since)
        ),
        at,
        "submissions",
    )


def test_runs_capped(log: AttemptLog, user_id: str, at: datetime) -> None:
    """Counted apart from the submissions: `api/submission.md`, The run caps."""
    faults = RunFaultLog(log.root)
    capped(
        lambda since: (
            len(TestRunLog(log.root).for_user(user_id, since=since))
            + len(faults.for_user(user_id, kind=RunKind.TEST_RUN, since=since))
        ),
        at,
        "test runs",
    )


class Admitted(BaseModel):
    """A submission past the sitting's checks and the caps, before its run."""

    sitting: Sitting
    cases: list[TestCase]
    at: datetime


def admit(
    sittings: SittingStore,
    cases: CaseLog,
    log: AttemptLog,
    sitting_id: str,
    *,
    user_id: str,
    cold: bool = False,
    now: datetime | None = None,
    caps: Callable[[AttemptLog, str, datetime], None] = submissions_capped,
) -> Admitted:
    # taken before the run: judging takes seconds the solver did not spend
    # a paused clock stops the timing, not the practice: the attempt carries
    # the time the clock ran, which excludes the open pause
    with _changing(sittings, sitting_id, user_id, now, cold=cold) as (one, at):
        caps(log, user_id, at)
        one = sittings.touch(one, at)
    return Admitted(sitting=one, cases=cases.for_problem(one.problem_id), at=at)


def _closes(solving: DerivedSitting | None) -> datetime | None:
    """When the solving sitting ended or will end: a timer's stop, else the
    gap past its last act. None while a timer runs."""
    if solving is None:
        return None
    if solving.ended_at is not None or solving.timed:
        return solving.ended_at
    return solving.last + GAP


def carry(
    attempts: Sequence[Attempt],
    ran: Sequence[TestRunHead],
    *,
    run_started_at: datetime | None,
    now: datetime | None = None,
) -> Carry:
    """The code the editor may open on. `attempts` and `ran` are one user's
    on one problem; `run_started_at` is the start of the card run the problem
    was opened from, none where it was opened elsewhere."""
    at = now or _clock()
    ordered = sorted(
        (one for one in attempts if one.assistance is None), key=lambda one: one.finished_at
    )
    solves = [one for one in ordered if one.solved]
    solving = next(
        (
            one
            for one in derived(ordered, ran)
            if solves and any(each.id == solves[-1].id for each in one.attempts)
        ),
        None,
    )
    open_ = solving is not None and not solving.over(at)
    last = ordered[-1] if ordered else None
    carried = (
        last is not None
        and last.code is not None
        and (not last.solved or open_)
        and (run_started_at is None or last.finished_at >= run_started_at)
    )
    return Carry(
        code=last.code if carried and last else None,
        at=last.finished_at if carried and last else None,
        solved_at=solves[-1].finished_at if solves else None,
        solving_open=open_,
        solved_closes_at=_closes(solving),
        solved_code=solves[-1].code if solves else None,
        run_started_at=run_started_at,
    )


def claim(
    log: AttemptLog,
    attempt_id: str,
    techniques: Sequence[str],
    *,
    candidates: Sequence[str],
    user_id: str,
    confidence: Confidence,
    declined: bool = False,
) -> AttemptClaim:
    """The user's answer to which of the problem's techniques the attempt
    used. `candidates` is the problem's derived view, which the caller loads
    from the solution logs this call never opens."""
    owned_attempt(log, attempt_id, user_id=user_id)
    outside = [code for code in techniques if code not in candidates]
    if outside:
        raise Refused(f"not among the problem's techniques: {', '.join(outside)}")
    try:
        written = mint.user_claim(
            attempt_id, list(techniques), confidence=confidence, declined=declined
        )
    except ValidationError as error:
        # the request's fault rather than the engine's: a claim naming nothing
        raise Refused("; ".join(one["msg"] for one in error.errors())) from error
    log.append_claim(written)
    return written


def modes(attempt: Attempt, run: AttemptVerification | None) -> list[FailureMode]:
    """The failure modes an attempt's verdict leaves open, which
    `api/self-labels.md` splits by whether the attempt solved the problem. An
    attempt that crashed on every case is asked nothing: the code reached no
    answer, so no mode is more than a guess."""
    if attempt.solved:
        return [FailureMode.SPEED, FailureMode.NONE]
    judged = run.results if run is not None else []
    if judged and all(one.outcome is CaseOutcome.CRASHED for one in judged):
        return []
    return [FailureMode.GAP, FailureMode.RUST, FailureMode.SYNTAX]


def label(log: AttemptLog, attempt_id: str, mode: FailureMode, *, user_id: str) -> SelfLabel:
    """The user's own verdict on why the attempt went the way it did."""
    attempt = owned_attempt(log, attempt_id, user_id=user_id)
    if mode not in modes(attempt, _verification(log, attempt_id, user_id)):
        # a label contradicting the verdict answers a settled question
        raise Refused(f"{mode.value} is not open to this attempt")
    written = mint.self_label(attempt_id, mode)
    log.append_self_label(written)
    return written


def _verification(log: AttemptLog, attempt_id: str, user_id: str) -> AttemptVerification | None:
    # the latest run: a submission mints one, and a re-run appends another
    runs = log.verifications(user_id, attempt_id=attempt_id)
    return runs[-1] if runs else None


def owned_attempt(log: AttemptLog, attempt_id: str, *, user_id: str) -> Attempt:
    # another user's attempt reads as missing, as a sitting does
    found = next((one for one in log.attempts(user_id) if one.id == attempt_id), None)
    if found is None:
        raise Missing(f"no attempt {attempt_id}")
    return found


def unclaimed(log: AttemptLog, sitting_id: str, *, user_id: str) -> list[Asked]:
    """The sitting's attempts the user has not claimed, in the order they were
    submitted, each with the modes its verdict leaves open. A machine claim
    answers no question the loop asked."""
    answered = {one.attempt_id for one in log.claims(user_id) if one.source is ClaimSource.USER}
    runs = {one.attempt_id: one for one in log.verifications(user_id)}
    return [
        Asked(attempt=one, modes=modes(one, runs.get(one.id)))
        for one in log.attempts(user_id)
        if one.sitting_id == sitting_id and one.id not in answered
    ]


def start_clock(
    store: SittingStore, sitting_id: str, *, user_id: str, now: datetime | None = None
) -> Sitting:
    """Start an untimed sitting's clock on the user's press."""
    with _changing(store, sitting_id, user_id, now) as (one, at):
        if one.clock_started_at is not None:
            raise Refused(f"sitting {sitting_id}'s clock has already started")
        return _stored(store, one, clock_started_at=at, last_active_at=at)


def pause(
    store: SittingStore, sitting_id: str, *, user_id: str, now: datetime | None = None
) -> Sitting:
    with _changing(store, sitting_id, user_id, now) as (one, at):
        if one.clock_started_at is None:
            raise Refused(f"sitting {sitting_id}'s clock has not started")
        if one.cold:
            raise Refused(f"sitting {sitting_id} is cold, and a cold clock does not stop")
        if one.paused:
            raise Refused(f"sitting {sitting_id} is already paused")
        return _stored(store, one, pauses=[*one.pauses, Pause(at=at)], last_active_at=at)


def resume(
    store: SittingStore, sitting_id: str, *, user_id: str, now: datetime | None = None
) -> Sitting:
    with _changing(store, sitting_id, user_id, now) as (one, at):
        if not one.paused:
            raise Refused(f"sitting {sitting_id} is not paused")
        return _stored(store, one, pauses=_closed(one.pauses, at), last_active_at=at)


def end(
    store: SittingStore, sitting_id: str, *, user_id: str, now: datetime | None = None
) -> Sitting:
    with _changing(store, sitting_id, user_id, now) as (one, at):
        return _ended(store, one, at)


def _owned(store: SittingStore, sitting_id: str, user_id: str) -> Sitting:
    one = store.get(sitting_id, lock=True)
    # another user's sitting reads as missing, so an id reveals nothing
    if one is None or one.user_id != user_id:
        raise Missing(f"no sitting {sitting_id}")
    return one


@contextmanager
def _changing(
    store: SittingStore,
    sitting_id: str,
    user_id: str,
    now: datetime | None,
    *,
    cold: bool | None = None,
) -> Generator[tuple[Sitting, datetime]]:
    with store.root.transaction():
        one = _owned(store, sitting_id, user_id)
        if one.ended_at is not None:
            raise Refused(f"sitting {sitting_id} has ended")
        if cold is not None and one.cold != cold:
            raise Refused(f"sitting {sitting_id} is {'' if one.cold else 'not '}cold")
        at = max(now or _clock(), _active(one))
        one = _expire(store, one, at)
        if one.ended_at is None:
            yield one, at
            return
    # Commit the expiry before refusing the action.
    why = "reached its time limit" if one.ended_at == one.limit_at else "was left idle"
    raise Refused(f"sitting {sitting_id} {why} and has ended")


def _active(one: Sitting) -> datetime:
    # a sitting stored before the field carries none, and its start stands in
    return one.last_active_at or one.started_at


def over(one: Sitting, at: datetime) -> bool:
    """Ended, or ended by a bound though no read has closed it yet."""
    return one.ended_at is not None or lapsed(one, at) is not None


def lapsed(one: Sitting, at: datetime) -> datetime | None:
    """Where the idle bound or a cold sitting's limit ended the sitting by
    `at`, rather than where a reader happened to find it."""
    ends = [_active(one)] if at - _active(one) > timedelta(minutes=IDLE_MINUTES) else []
    if one.limit_at is not None and at > one.limit_at:
        ends.append(one.limit_at)
    return min(ends, default=None)


def _ended(store: SittingStore, one: Sitting, at: datetime) -> Sitting:
    return _stored(
        store, one, pauses=_closed(one.pauses, at) if one.paused else one.pauses, ended_at=at
    )


def _expire(store: SittingStore, one: Sitting, at: datetime) -> Sitting:
    if one.ended_at is None and (ended := lapsed(one, at)) is not None:
        return _ended(store, one, ended)
    return one


def _closed(pauses: list[Pause], at: datetime) -> list[Pause]:
    return [*pauses[:-1], Pause(at=pauses[-1].at, until=at)]


def _stored(store: SittingStore, one: Sitting, **changes: object) -> Sitting:
    # revalidated rather than copied: `model_copy` would write a record the
    # interval rules never read
    revised = Sitting.model_validate(one.model_dump() | changes)
    store.put(revised)
    return revised


def _clock() -> datetime:
    return datetime.now(UTC)

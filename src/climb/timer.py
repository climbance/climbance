"""Timed practice and the acts of untimed practice on a problem:
`api/sitting.md`, The timer."""

from collections.abc import Callable
from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict

from climb import mint
from climb.cases import CaseLog
from climb.log import TimerStore
from climb.log.run_faults import admit_run
from climb.log.users import known, lock_user
from climb.problems import ProblemStore
from climb.schema import Pause, RunKind, Sitting, TestCase, Timer, Untimed
from climb.sitting import Missing, Refused, servable


class Timed(BaseModel):
    """A timer and its elapsed time on the engine's clock, so a page counting
    on from it shows the number an attempt would carry."""

    model_config = ConfigDict(frozen=True)

    timer: Timer
    elapsed_sec: float


def started(
    problems: ProblemStore,
    store: TimerStore,
    problem_id: str,
    *,
    user_id: str,
    device: str | None = None,
    now: datetime | None = None,
) -> Timed:
    """The timer running on the problem, or a new one: a second tab reaches
    the running one."""
    servable(problems, problem_id)
    with store.root.transaction(), store.root.begin() as conn:
        known(conn, user_id)
        lock_user(conn, user_id)
        at = now or _clock()
        one = store.running(user_id, problem_id, lock=True)
        if one is None:
            one = mint.timer(user_id, problem_id, at, device)
            store.put(one)
    return Timed(timer=one, elapsed_sec=one.elapsed(at))


def running(store: TimerStore, problem_id: str, *, user_id: str) -> Timer | None:
    return store.running(user_id, problem_id)


def pause(store: TimerStore, timer_id: str, *, user_id: str, now: datetime | None = None) -> Timed:
    def paused(one: Timer, at: datetime) -> Timer:
        if one.paused:
            raise Refused(f"timer {timer_id} is already paused")
        return _revised(one, pauses=[*one.pauses, Pause(at=at)])

    return _moved(store, timer_id, user_id, now, paused)


def resume(store: TimerStore, timer_id: str, *, user_id: str, now: datetime | None = None) -> Timed:
    def resumed(one: Timer, at: datetime) -> Timer:
        if not one.paused:
            raise Refused(f"timer {timer_id} is not paused")
        return _revised(one, pauses=_closed(one.pauses, at))

    return _moved(store, timer_id, user_id, now, resumed)


def stop(store: TimerStore, timer_id: str, *, user_id: str, now: datetime | None = None) -> Timed:
    def stopped(one: Timer, at: datetime) -> Timer:
        pauses = _closed(one.pauses, at) if one.paused else one.pauses
        return _revised(one, pauses=pauses, stopped_at=at)

    return _moved(store, timer_id, user_id, now, stopped)


def stop_at_submission(store: TimerStore, timer: Timer, at: datetime) -> Timer:
    """Stop at the solve, unless another request already stopped this timer."""
    current = store.get(timer.id, lock=True)
    if current is None:
        raise Missing(f"no timer {timer.id}")
    if not current.running:
        return current
    end = max(at, timer.started_at)
    pauses = _closed(timer.pauses, end) if timer.paused else timer.pauses
    stopped = _revised(timer, pauses=pauses, stopped_at=end)
    store.put(stopped)
    return stopped


class Practice(BaseModel):
    """An act on a problem past its checks and the caps, before its run: on
    the running timer, or untimed."""

    model_config = ConfigDict(frozen=True)

    held: Timer | Untimed | Sitting  # a stored sitting's: an assisted one
    cases: list[TestCase]
    at: datetime


def practised(
    problems: ProblemStore,
    timers: TimerStore,
    cases: CaseLog,
    problem_id: str,
    *,
    user_id: str,
    now: datetime | None = None,
    kind: RunKind = RunKind.SUBMISSION,
) -> Practice:
    # taken before the run: judging takes seconds the solver did not spend
    servable(problems, problem_id)
    with timers.root.transaction():
        admit_run(timers.root, user_id, kind, now or _clock())
        one = timers.running(user_id, problem_id, lock=True)
        at = now or _clock()
    held = one if one is not None else Untimed(user_id=user_id, problem_id=problem_id)
    return Practice(held=held, cases=cases.for_problem(problem_id), at=at)


def _moved(
    store: TimerStore,
    timer_id: str,
    user_id: str,
    now: datetime | None,
    move: Callable[[Timer, datetime], Timer],
) -> Timed:
    with store.root.transaction():
        one = store.get(timer_id, lock=True)
        # another user's timer reads as missing, so an id reveals nothing
        if one is None or one.user_id != user_id:
            raise Missing(f"no timer {timer_id}")
        if one.stopped_at is not None:
            raise Refused(f"timer {timer_id} has stopped")
        at = max(now or _clock(), one.started_at)
        moved = move(one, at)
        store.put(moved)
    return Timed(timer=moved, elapsed_sec=moved.elapsed(at))


def _revised(one: Timer, **changes: object) -> Timer:
    # revalidated rather than copied, so the interval rules read the change
    return Timer.model_validate(one.model_dump() | changes)


def _closed(pauses: list[Pause], at: datetime) -> list[Pause]:
    return [*pauses[:-1], Pause(at=pauses[-1].at, until=at)]


def _clock() -> datetime:
    return datetime.now(UTC)

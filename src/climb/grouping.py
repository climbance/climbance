"""A user's sittings, derived from the log on every read: `api/sitting.md`,
The derived sitting."""

from collections import defaultdict
from collections.abc import Iterable
from datetime import datetime, timedelta

from pydantic import BaseModel, ConfigDict

from climb.log import SittingStore, TimerStore
from climb.schema import Attempt, Sitting, TestRunHead, Timer
from climb.storage import Database

# the gap past which the next act on a problem starts a new sitting
GAP = timedelta(minutes=45)


class DerivedSitting(BaseModel):
    """One stretch of work on one problem, and where its bounds come from."""

    model_config = ConfigDict(frozen=True)

    key: str  # the stored sitting's id, the timer's id, or the first act's
    problem_id: str
    began: datetime
    last: datetime  # its last act
    attempts: list[Attempt]  # in the order they were submitted
    # where the record says it ended: a stored sitting's end, a timer's stop
    ended_at: datetime | None = None
    timed: bool = False
    stored: bool = False
    assisted: bool = False

    def over(self, now: datetime) -> bool:
        """Ended, or idle past the gap. A running timer is never over."""
        if self.ended_at is not None:
            return True
        if self.timed:
            return False
        return now - self.last > GAP


class _Act(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    problem_id: str
    at: datetime
    sitting_id: str | None
    timer_id: str | None
    attempt: Attempt | None = None


def grouped(attempts: Iterable[Attempt], ran: Iterable[TestRunHead]) -> list[list[Attempt]]:
    """The attempts of each sitting holding one, in the order submitted."""
    return [one.attempts for one in derived(attempts, ran) if one.attempts]


def derived(
    attempts: Iterable[Attempt],
    ran: Iterable[TestRunHead],
    *,
    timers: Iterable[Timer] = (),
    stored: Iterable[Sitting] = (),
) -> list[DerivedSitting]:
    """One user's sittings, oldest first. `timers` and `stored` add the
    sittings that hold no act yet, which the ladder reads as skips."""
    acts = [
        *(
            _Act(
                id=one.id,
                problem_id=one.problem_id,
                at=one.finished_at,
                sitting_id=one.sitting_id,
                timer_id=one.timer_id,
                attempt=one,
            )
            for one in attempts
        ),
        *(
            _Act(
                id=one.id,
                problem_id=one.problem_id,
                at=one.created_at,
                sitting_id=one.sitting_id,
                timer_id=one.timer_id,
            )
            for one in ran
        ),
    ]
    keyed: dict[str, list[_Act]] = defaultdict(list)
    for key, act in _keys(acts):
        keyed[key].append(act)
    timer_of = {one.id: one for one in timers}
    stored_of = {one.id: one for one in stored}
    out = [_sitting(key, held, timer_of, stored_of) for key, held in keyed.items()]
    for one in timer_of.values():
        if one.id not in keyed:
            out.append(_empty(one.id, one.problem_id, one.started_at, one.stopped_at, timed=True))
    for one in stored_of.values():
        if one.id not in keyed:
            out.append(
                _empty(
                    one.id, one.problem_id, one.started_at, one.ended_at, stored=True
                ).model_copy(update={"assisted": one.assistance is not None})
            )
    return sorted(out, key=lambda one: (one.began, one.key))


def _keys(acts: list[_Act]) -> Iterable[tuple[str, _Act]]:
    # untimed acts on a problem chain while each follows the last within the
    # gap; a timed act between two breaks the chain
    chain: dict[str, tuple[str, datetime] | None] = {}
    for act in sorted(acts, key=lambda one: (one.at, one.id)):
        if act.sitting_id is not None:
            yield act.sitting_id, act
            continue
        if act.timer_id is not None:
            chain[act.problem_id] = None
            yield act.timer_id, act
            continue
        open_ = chain.get(act.problem_id)
        if open_ is None or act.at - open_[1] > GAP:
            open_ = (f"gap:{act.id}", act.at)
        chain[act.problem_id] = (open_[0], act.at)
        yield open_[0], act


def _sitting(
    key: str, held: list[_Act], timers: dict[str, Timer], stored: dict[str, Sitting]
) -> DerivedSitting:
    first = held[0]
    timer = timers.get(first.timer_id) if first.timer_id else None
    record = stored.get(first.sitting_id) if first.sitting_id else None
    starts: list[datetime] = [held[0].at]
    starts += [timer.started_at] if timer else []
    starts += [record.started_at] if record else []
    began = min(starts)
    return DerivedSitting(
        key=key,
        problem_id=first.problem_id,
        began=began,
        last=held[-1].at,
        attempts=[one.attempt for one in held if one.attempt is not None],
        ended_at=timer.stopped_at if timer else record.ended_at if record else None,
        timed=first.timer_id is not None,
        stored=first.sitting_id is not None,
        assisted=record is not None and record.assistance is not None,
    )


def _empty(
    key: str,
    problem_id: str,
    began: datetime,
    ended_at: datetime | None,
    *,
    timed: bool = False,
    stored: bool = False,
) -> DerivedSitting:
    return DerivedSitting(
        key=key,
        problem_id=problem_id,
        began=began,
        last=began,
        attempts=[],
        ended_at=ended_at,
        timed=timed,
        stored=stored,
    )


def held(
    root: Database, user_id: str, attempts: Iterable[Attempt], ran: Iterable[TestRunHead]
) -> list[DerivedSitting]:
    """The user's sittings, those holding no act yet included."""
    return derived(
        attempts,
        ran,
        timers=TimerStore(root).all(user_id),
        stored=SittingStore(root).all(user_id),
    )

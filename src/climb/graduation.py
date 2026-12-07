"""A started card's state past its ladder, and the next spaced check or recall
it waits for: `api/card-states.md` and The template schedule."""

from collections.abc import Iterable, Mapping, Sequence
from datetime import UTC, datetime
from enum import StrEnum

from fsrs import Rating
from pydantic import BaseModel, ConfigDict

from climb.knowledge.schedule import Review
from climb.ladder import CardState, Rung, card_state
from climb.schema import (
    Attempt,
    Card,
    CardRun,
    Problem,
    ProblemHead,
    RecallAttempt,
    TestRunHead,
)
from climb.template_schedule import check, due, recall_rating, reviews


class NextKind(StrEnum):
    CHECK = "check"
    RECALL = "recall"


class Next(BaseModel):
    """The spaced check a template waits for, or a graduated card's next due
    recall. `owed` is the check's alone."""

    kind: NextKind
    template_id: str
    opens: datetime
    owed: datetime | None = None


class Waits(BaseModel):
    """What a card past its ladder still waits for: `api/card-states.md`."""

    model_config = ConfigDict(frozen=True)

    checks: list[Next] = []  # each spaced check, the earliest first
    probe: bool = False  # no probe is solved, and none is waived
    # each lapsed template's first review rated Again
    lapses: dict[str, datetime] = {}


def reading(
    card: Card,
    run: CardRun | None,
    rungs: Sequence[Rung],
    attempts: Sequence[Attempt],
    problems: Mapping[str, Problem | ProblemHead],
    recalls: Sequence[RecallAttempt],
    *,
    ran: Sequence[TestRunHead] = (),
) -> tuple[CardState, Next | None]:
    state, waits, recall = fold(card, run, rungs, attempts, problems, recalls, ran=ran)
    return state, waits.checks[0] if waits.checks else recall


def checks(
    card: Card,
    run: CardRun | None,
    rungs: Sequence[Rung],
    attempts: Sequence[Attempt],
    problems: Mapping[str, Problem | ProblemHead],
    recalls: Sequence[RecallAttempt],
    *,
    ran: Sequence[TestRunHead] = (),
) -> list[Next]:
    """Every spaced check the card waits for, the earliest first."""
    return fold(card, run, rungs, attempts, problems, recalls, ran=ran)[1].checks


def fold(
    card: Card,
    run: CardRun | None,
    rungs: Sequence[Rung],
    attempts: Sequence[Attempt],
    problems: Mapping[str, Problem | ProblemHead],
    recalls: Sequence[RecallAttempt],
    *,
    ran: Sequence[TestRunHead] = (),
) -> tuple[CardState, Waits, Next | None]:
    """The card state, what the card waits for, and a graduated card's next
    due recall."""
    state = card_state(run is not None, rungs)
    if run is None or state is CardState.NOT_STARTED:
        return state, Waits(), None
    required = sorted((one for one in rungs if one.required), key=_joined)
    # the ladder as it stood each time a rung joined, the earliest first: a
    # graduated card no longer reads the ladder, so a rung that joined after
    # the graduation is left out, solved or not: `api/card-states.md`
    for n, last in enumerate(required, start=1):
        held, later = required[:n], required[n:]
        if not last.solved:
            break
        if later and _joined(later[0]) == _joined(last):
            continue
        # a card graduates no earlier than its ladder was solved
        if later and _consolidated(run, held, attempts) >= _joined(later[0]):
            continue
        past, waits, recall, graduated = _past_ladder(
            card, run, held, attempts, problems, recalls, ran
        )
        if not later or (graduated is not None and graduated < _joined(later[0])):
            return past, waits, recall
    return CardState.ACQUIRING, Waits(), None


def _joined(rung: Rung) -> datetime:
    """A rung with no moment was on the ladder all along."""
    return rung.joined or datetime.min.replace(tzinfo=UTC)


def _past_ladder(
    card: Card,
    run: CardRun,
    rungs: Sequence[Rung],
    attempts: Sequence[Attempt],
    problems: Mapping[str, Problem | ProblemHead],
    recalls: Sequence[RecallAttempt],
    ran: Sequence[TestRunHead],
) -> tuple[CardState, Waits, Next | None, datetime | None]:
    """Consolidating, graduated or lapsed once every required rung is solved,
    with what the card waits for, the due recall and when the card first
    graduated."""
    first: datetime | None = None
    found = reviews(recalls, attempts, problems, ran=ran)
    recallable = [one.id for one in card.templates if one.recallable]
    probe = _probe_solved(run, attempts, problems)
    consolidated = _consolidated(run, rungs, attempts)
    probe_waived = bool(run.probes) and all(
        not problems[one.problem_id].served for one in run.probes
    )
    pending = dict.fromkeys(recallable, consolidated)
    graduated = False
    while True:
        passed = {t: _passed_check(t, at, recalls, found.get(t, [])) for t, at in pending.items()}
        needs_probe = not graduated and probe is None and not probe_waived
        if any(at is None for at in passed.values()) or needs_probe:
            waiting = [t for t, at in passed.items() if at is None]
            state = CardState.LAPSED if graduated else CardState.CONSOLIDATING
            waits = Waits(
                checks=_checks(waiting, found),
                probe=needs_probe,
                lapses={t: pending[t] for t in waiting} if graduated else {},
            )
            return state, waits, None, first
        moments = [at for at in passed.values() if at is not None]
        moment = max(moments + ([probe] if probe else []), default=consolidated)
        graduated = True
        first = first or moment
        lapsed = _lapses(recallable, found, after=moment)
        if not lapsed:
            return CardState.GRADUATED, Waits(), _next_recall(recallable, found), first
        pending = lapsed


def _consolidated(run: CardRun, rungs: Iterable[Rung], attempts: Iterable[Attempt]) -> datetime:
    """The solve of the last required rung, each rung's first since the run."""
    firsts: dict[str, datetime] = {}
    for one in attempts:
        if one.solved_unaided and one.finished_at >= run.started_at:
            seen = firsts.get(one.problem_id)
            firsts[one.problem_id] = one.finished_at if seen is None else min(seen, one.finished_at)
    return max(firsts[rung.problem.id] for rung in rungs if rung.required)


def _probe_solved(
    run: CardRun, attempts: Iterable[Attempt], problems: Mapping[str, Problem | ProblemHead]
) -> datetime | None:
    probed = {one.problem_id for one in run.probes}
    return min(
        (
            one.finished_at
            for one in attempts
            if one.problem_id in probed
            and one.solved_unaided
            and one.finished_at >= run.started_at
            and not problems[one.problem_id].defective
        ),
        default=None,
    )


def _passed_check(
    template: str, after: datetime, recalls: Iterable[RecallAttempt], found: Sequence[Review]
) -> datetime | None:
    """The first recall rated Good after `after`, once the check read from the
    reviews before it had opened."""
    for recall in sorted(recalls, key=lambda one: one.created_at):
        if recall.template_id != template or recall.created_at <= after:
            continue
        if recall_rating(recall) != Rating.Good:
            continue
        window = check([one for one in found if one.at < recall.created_at])
        if window is not None and recall.created_at >= window.opens:
            return recall.created_at
    return None


def _lapses(
    recallable: Iterable[str],
    found: Mapping[str, Sequence[Review]],
    *,
    after: datetime,
) -> dict[str, datetime]:
    """Each template rated Again since `after`, from its first such review."""
    lapsed: dict[str, datetime] = {}
    for template in recallable:
        failed = [
            one.at
            for one in found.get(template, [])
            if one.at > after and one.rating == Rating.Again
        ]
        if failed:
            lapsed[template] = min(failed)
    return lapsed


def _checks(waiting: Iterable[str], found: Mapping[str, Sequence[Review]]) -> list[Next]:
    windows = [(t, w) for t in waiting if (w := check(found.get(t, []))) is not None]
    return [
        Next(kind=NextKind.CHECK, template_id=t, opens=w.opens, owed=w.owed)
        for t, w in sorted(windows, key=lambda one: one[1].opens)
    ]


def _next_recall(recallable: Iterable[str], found: Mapping[str, Sequence[Review]]) -> Next | None:
    dues = [(t, at) for t in recallable if (at := due(found.get(t, []))) is not None]
    if not dues:
        return None
    template, at = min(dues, key=lambda one: one[1])
    return Next(kind=NextKind.RECALL, template_id=template, opens=at)

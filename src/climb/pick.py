"""The one act the board serves: `api/pick.md`."""

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime

from pydantic import BaseModel

from climb.graduation import Next, NextKind, Waits
from climb.knowledge.schedule import Review
from climb.ladder import CardState, Rung, next_rung
from climb.schema import Act, Attempt, Card, CardRun, Problem, ProblemHead, Rank
from climb.template_schedule import recall_probability

CAP = 2  # cards in flight
LISTED = 3  # offers the board lists under the pick


class Pick(BaseModel):
    rank: Rank
    act: Act
    card_slug: str
    template_id: str | None = None  # absent on a probe and a new card
    problem_id: str | None = None  # a sitting's alone
    probe: bool = False  # a probe ranks with the rungs, and reads apart from them


@dataclass(frozen=True, slots=True)
class CardReading:
    """One card as the pick reads it, folded as the cards list folds it."""

    card: Card
    depth: int
    locked: bool
    run: CardRun | None
    rungs: Sequence[Rung]
    state: CardState
    next: Next | None
    ability: float | None = None  # the card's technique's, absent with no game
    waits: Waits = field(default_factory=Waits)


def in_flight(reading: CardReading, now: datetime) -> bool:
    if reading.state is CardState.ACQUIRING:
        return True
    return reading.state is CardState.CONSOLIDATING and _check_open(reading.next, now)


def pick(
    readings: Iterable[CardReading],
    reviews: Mapping[str, Sequence[Review]],
    problems: Iterable[Problem | ProblemHead],
    attempts: Iterable[Attempt],
    now: datetime,
) -> Pick | None:
    found = offers(readings, reviews, problems, attempts, now)
    return found[0] if found else None


def listed(found: Sequence[Pick]) -> list[Pick]:
    """The offers under the pick, a new card left to the pick alone."""
    return [one for one in found[1:] if one.rank is not Rank.NEW_CARD][:LISTED]


def next_steps(found: Sequence[Pick]) -> dict[str, tuple[int, Pick]]:
    """Each card's first offer and its place among every offer, by slug. A new
    card's start is no step, since the card's row is the start."""
    steps: dict[str, tuple[int, Pick]] = {}
    for order, one in enumerate(found):
        if one.rank is not Rank.NEW_CARD and one.card_slug not in steps:
            steps[one.card_slug] = (order, one)
    return steps


def in_progress(state: CardState) -> bool:
    """A lapsed card has a recall waiting: `web-app/pages/practice/board/`."""
    return state in (CardState.ACQUIRING, CardState.CONSOLIDATING, CardState.LAPSED)


def continues(state: CardState, step: Pick | None) -> bool:
    """Under Continue studying: in progress, or graduated with a review due."""
    return in_progress(state) or (step is not None and step.rank is Rank.DUE_REVIEW)


def offers(
    readings: Iterable[CardReading],
    reviews: Mapping[str, Sequence[Review]],
    problems: Iterable[Problem | ProblemHead],
    attempts: Iterable[Attempt],
    now: datetime,
) -> list[Pick]:
    """Every offer, first served first."""
    readings, problems, attempts = list(readings), list(problems), list(attempts)
    offered: list[tuple[tuple[int, float, int, float, str], Pick]] = []

    def offer(
        rank: Rank,
        reading: CardReading,
        act: Act,
        *,
        template_id: str | None = None,
        problem_id: str | None = None,
        probe: bool = False,
    ) -> None:
        template = template_id
        chance = recall_probability(reviews.get(template, []), now) if template else None
        # a technique with no game ranks first, as the least practised
        known = -math.inf if reading.ability is None else reading.ability
        key = (rank, 1.0 if chance is None else chance, reading.depth, known, reading.card.slug)
        chosen = Pick(
            rank=rank,
            act=act,
            card_slug=reading.card.slug,
            template_id=template_id,
            problem_id=problem_id,
            probe=probe,
        )
        offered.append((key, chosen))

    owed = False
    for reading in readings:
        upcoming, state = reading.next, reading.state
        if state in (CardState.CONSOLIDATING, CardState.LAPSED) and _check_open(upcoming, now):
            assert upcoming is not None
            late = upcoming.owed is not None and now >= upcoming.owed
            owed = owed or late
            rank = Rank.OWED_CHECK if late else Rank.OPEN_CHECK
            offer(rank, reading, Act.RECALL, template_id=upcoming.template_id)
        elif state is CardState.GRADUATED and upcoming is not None and now >= upcoming.opens:
            template = upcoming.template_id
            # a failure that missed the form lapsed the card: `api/pick.md`
            problem = _unsolved(template, problems, attempts)
            act = Act.SITTING if problem else Act.RECALL
            offer(Rank.DUE_REVIEW, reading, act, template_id=template, problem_id=problem)
        elif state is CardState.ACQUIRING:
            rung = next_rung(reading.rungs)
            if rung is not None:
                offer(Rank.RUNG, reading, Act.SITTING, problem_id=rung.problem.id)
        if state is CardState.CONSOLIDATING and (probe := _probe(reading, problems, attempts)):
            offer(Rank.RUNG, reading, Act.SITTING, problem_id=probe, probe=True)

    flying = sum(in_flight(one, now) for one in readings)
    if flying < CAP and not owed:
        for reading in readings:
            if reading.state is CardState.NOT_STARTED and not reading.locked:
                offer(Rank.NEW_CARD, reading, Act.START)
    return [one for _, one in sorted(offered, key=lambda one: one[0])]


def _check_open(upcoming: Next | None, now: datetime) -> bool:
    return upcoming is not None and upcoming.kind is NextKind.CHECK and now >= upcoming.opens


def _solved(attempts: Iterable[Attempt]) -> set[str]:
    return {one.problem_id for one in attempts if one.solved_unaided}


def _unsolved(
    template: str, problems: Iterable[Problem | ProblemHead], attempts: Iterable[Attempt]
) -> str | None:
    """A live problem written for the template that the user has not solved,
    one never attempted first."""
    attempts = list(attempts)
    solved, tried = _solved(attempts), {one.problem_id for one in attempts}
    written = sorted(
        (one for one in problems if one.target_template_id == template and one.served),
        key=lambda one: (one.id in tried, one.id),
    )
    return next((one.id for one in written if one.id not in solved), None)


def _probe(
    reading: CardReading, problems: Iterable[Problem | ProblemHead], attempts: Iterable[Attempt]
) -> str | None:
    """The run's next unattempted probe, while no probe of the run is solved."""
    if reading.run is None:
        return None
    since = [one for one in attempts if one.finished_at >= reading.run.started_at]
    by_id = {one.id: one for one in problems}
    probed = [one.problem_id for one in reading.run.probes if one.problem_id in by_id]
    if any(not by_id[one].defective for one in set(probed) & _solved(since)):
        return None
    tried = {one.problem_id for one in since}
    return next((one for one in probed if by_id[one].served and one not in tried), None)

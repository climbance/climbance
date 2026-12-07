"""Each technique's ability on the contest scale: `api/mastery.md`."""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime

from pydantic import BaseModel, ConfigDict

from climb import glicko
from climb.attempt_claims import resolve_techniques
from climb.board.execution import (
    FIRST_SOLVE,
    LATER_SOLVE,
    MISSED,
    SYNTAX_FAILURE,
    score,
    sittings,
    through_first_solve,
)
from climb.glicko import GROWTH, START, START_DEVIATION, Game, Rated
from climb.ids import settings_hash
from climb.ratings import Scored
from climb.schema import Attempt, AttemptClaim, Problem, ProblemHead, SelfLabel, TestRunHead

# points a practice sitting is easier than a contest; a guess no data fits
GAP = 200.0
SETTINGS_HASH = settings_hash(
    [FIRST_SOLVE, LATER_SOLVE, SYNTAX_FAILURE, sorted(MISSED), GAP, START, START_DEVIATION, GROWTH]
)


class Sat(BaseModel):
    """One sitting read as a game for each technique it counts for."""

    model_config = ConfigDict(frozen=True)

    day: date
    problem_id: str
    techniques: frozenset[str]
    score: float


class Ability(BaseModel):
    """A technique's reading, absent while the technique has no game."""

    model_config = ConfigDict(frozen=True)

    rating: float
    deviation: float
    games: int


def ability(held: Mapping[str, tuple[Rated, int]], technique: str) -> Ability | None:
    if technique not in held:
        return None
    rated, games = held[technique]
    return Ability(rating=rated.rating, deviation=rated.deviation, games=games)


def practised(
    attempts: Iterable[Attempt],
    problems: Mapping[str, Problem | ProblemHead],
    claims: Mapping[str, AttemptClaim],
    labels: Mapping[str, SelfLabel],
    at: datetime,
    *,
    ran: Iterable[TestRunHead] = (),
) -> list[Sat]:
    """The sittings, each with its execution score, from the attempts ended
    by `at`."""
    found: list[Sat] = []
    shown = [one for one in attempts if one.finished_at <= at]
    for whole in sittings(shown, [one for one in ran if one.created_at <= at]):
        problem = problems[whole[0].problem_id]
        if problem.defective:
            continue
        sitting = through_first_solve(whole)
        label = labels.get(sitting[-1].id)
        found.append(
            Sat(
                day=sitting[-1].finished_at.astimezone(UTC).date(),
                problem_id=problem.id,
                techniques=frozenset(
                    t for one in sitting for t in resolve_techniques(one, problem, claims)
                ),
                score=score(sitting, label.mode if label else None),
            )
        )
    return found


def abilities(
    sat: Iterable[Sat],
    scores: Mapping[str, Rated],
    start: Rated,
    at: datetime,
) -> dict[str, tuple[Rated, int]]:
    """Each technique's ability at `at` and the games it read. A sitting on a
    problem with no score has no opponent, and counts for no ability."""
    games: dict[str, list[tuple[date, Game]]] = defaultdict(list)
    for one in sat:
        if one.problem_id not in scores:
            continue
        rated = scores[one.problem_id]
        opponent = Rated(rating=rated.rating - GAP, deviation=rated.deviation)
        for technique in one.techniques:
            games[technique].append((one.day, Game(opponent=opponent, score=one.score)))
    return {
        technique: (glicko.replayed(found, at, start), len(found))
        for technique, found in games.items()
    }


@dataclass(frozen=True)
class Logged:
    """One user's log, and the problems it names with their standing scores,
    as the abilities read them."""

    stands: Mapping[str, Scored]
    problems: Mapping[str, Problem | ProblemHead]
    attempts: list[Attempt]
    ran: list[TestRunHead]
    claims: Mapping[str, AttemptClaim]
    labels: Mapping[str, SelfLabel]


def held_abilities(read: Logged, at: datetime) -> dict[str, tuple[Rated, int]]:
    """The abilities of a log already read, at the standing gap."""
    sat = practised(read.attempts, read.problems, read.claims, read.labels, at, ran=read.ran)
    scores = {
        key: Rated(rating=one.score, deviation=one.deviation or 0.0)
        for key, one in read.stands.items()
    }
    return abilities(sat, scores, Rated(rating=START, deviation=START_DEVIATION), at)

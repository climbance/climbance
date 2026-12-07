from datetime import UTC, datetime, timedelta

from helpers import PROVENANCE, seed_problem

from climb.board.ability import GAP, Sat, abilities
from climb.cases import CaseLog
from climb.glicko import START, START_DEVIATION, Game, Rated, replayed
from climb.mint import case, user_rating
from climb.ratings import RatingLog

T0 = datetime(2026, 11, 2, 10, tzinfo=UTC)
DAY = timedelta(days=1)
START_AT = Rated(rating=START, deviation=START_DEVIATION)
SCORES = {"p1": Rated(rating=1500.0, deviation=0.0)}


def sat(day: int, score: float, *, problem: str = "p1") -> Sat:
    return Sat(
        day=(T0 + day * DAY).date(),
        problem_id=problem,
        techniques=frozenset({"greedy"}),
        score=score,
    )


def test_a_sitting_is_a_game_against_the_score_minus_the_gap():
    """A practice sitting is easier than a contest by the gap."""
    scores = {"p1": Rated(rating=START + GAP, deviation=0.0)}
    even = Game(opponent=Rated(rating=START, deviation=0.0), score=1.0)

    found = abilities([sat(0, 1.0)], scores, START_AT, T0)["greedy"][0]

    assert found == replayed([(T0.date(), even)], T0, START_AT)


def test_a_sitting_on_a_problem_with_no_score_is_no_game():
    """A problem labelled by the generator alone has no opponent rating."""
    assert abilities([sat(0, 1.0, problem="unrated")], SCORES, START_AT, T0) == {}


def test_more_sittings_narrow_the_deviation():
    """The reader of an ability needs to know how sure it is."""
    two = abilities([sat(n, 0.5) for n in range(2)], SCORES, START_AT, T0 + DAY)
    forty = abilities([sat(n, 0.5) for n in range(40)], SCORES, START_AT, T0 + 40 * DAY)

    assert forty["greedy"][0].deviation < two["greedy"][0].deviation
    assert (two["greedy"][1], forty["greedy"][1]) == (2, 40)


def rated(root, problem_id, techniques, score=1500.0):
    seed_problem(root, id=problem_id, techniques=techniques)
    CaseLog(root).append(case(problem_id, [3], 6, provenance=PROVENANCE))
    RatingLog(root).append(user_rating(problem_id, score))

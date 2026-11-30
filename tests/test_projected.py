import random
import statistics
from datetime import timedelta

import pytest
from helpers import browsing
from test_chance_to_solve import T0, cold_solve, rated

from climb.glicko import START, START_DEVIATION, Rated
from climb.projected import ContestProblem, _Shape, contest, project, projected

USER = "u-4f9c2a"
SURE = Rated(rating=1500.0, deviation=0.0)


def problem(rating: float, *needs: tuple[str, ...], count: int = 1) -> ContestProblem:
    return ContestProblem(rating=rating, needs=needs, count=count)


CONTEST = [
    problem(1000, ("greedy",)),
    problem(1600, ("greedy",), ("math",)),
    problem(2200, ("dynamic-programming",)),
    problem(2600),
]


def sure(rating: float) -> Rated:
    return Rated(rating=rating, deviation=0.0)


def test_equal_abilities_project_that_ability():
    """A user equally able in every technique projects that ability."""
    held = {t: sure(1700) for t in ("greedy", "math", "dynamic-programming")}

    found = project(held, sure(1700), CONTEST)

    assert found.rating == pytest.approx(1700, abs=0.01)
    assert found.deviation == pytest.approx(0, abs=0.01)


def test_a_stronger_technique_raises_the_projection():
    """Expected solves rise with any one technique's ability."""
    even = project({}, SURE, CONTEST)
    strong = project({"dynamic-programming": sure(2100)}, SURE, CONTEST)

    assert strong.rating > even.rating


def test_a_problem_reads_its_weakest_need():
    """Raising one of two needs leaves the problem at the other."""
    only = [problem(1600, ("greedy",), ("math",))]

    found = project({"greedy": sure(2400)}, SURE, only)

    assert found.rating == pytest.approx(1500, abs=0.01)


def test_a_need_is_met_by_its_strongest_technique():
    """A tag naming two searches needs either one."""
    only = [problem(1600, ("breadth-first-search", "depth-first-search"))]

    found = project({"depth-first-search": sure(1900)}, SURE, only)

    assert found.rating == pytest.approx(1900, abs=0.01)


def test_a_problem_naming_no_technique_reads_the_start():
    """The engine predicts nothing finer for it than the start."""
    found = project({"greedy": sure(2400)}, sure(1300), [problem(2600)])

    assert found.rating == pytest.approx(1300, abs=0.01)


def test_wider_abilities_widen_the_projection():
    """The deviation is the projection's spread over draws of the abilities."""
    narrow = project({}, Rated(rating=1500, deviation=60), CONTEST)
    wide = project({}, Rated(rating=1500, deviation=300), CONTEST)

    assert 0 < narrow.deviation < wide.deviation
    assert project({}, Rated(rating=1500, deviation=60), CONTEST) == narrow


def test_the_contest_holds_the_window_s_rated_problems():
    """593 rated problems in 101 rounds, as the distribution counted."""
    assert sum(one.count for one in contest()) == 593


def test_a_new_user_projects_the_start(database):
    """With no sitting, every technique is the start, and as unsure."""
    found = projected(database, USER)

    assert found.rating == pytest.approx(START, abs=0.01)
    assert found.deviation == pytest.approx(START_DEVIATION, rel=0.1)
    assert found.techniques == 0


def test_a_cold_solve_raises_the_projection(database):
    """The projection reads the same abilities the chance to solve does."""
    rated(database, "p1", ["greedy"], score=1800.0)
    cold_solve(database, T0)

    found = projected(database, USER, T0 + timedelta(hours=1))

    assert found.rating > START
    assert found.techniques >= 1


def test_the_route_returns_the_projection_and_its_deviation(database):
    """A new user's projection is the start, as the function's is."""
    found = browsing(database, USER).get("/api/projection").json()

    assert found["rating"] == pytest.approx(START, abs=0.01)
    assert found["deviation"] > 0


def test_the_techniques_count_those_the_contest_needs():
    """A technique no contest problem needs moves nothing, so is not counted."""
    found = project({"greedy": sure(1600), "knapsack-unused": sure(1600)}, SURE, CONTEST)

    assert found.techniques == 1


# the projection on the real contest, as agreed on 2026-11-30: the rating's
# root found by Newton's method, and the deviation by the secant
FRESH = Rated(rating=1400.0, deviation=350.0)
HELD = {
    "greedy": Rated(rating=1650.0, deviation=110.0),
    "sorting": Rated(rating=1500.0, deviation=90.0),
    "dynamic-programming": Rated(rating=1200.0, deviation=200.0),
    "math": Rated(rating=1350.0, deviation=150.0),
}


@pytest.mark.parametrize(
    ("held", "start", "rating", "deviation"),
    [
        ({}, FRESH, 1400.000000000091, 350.0),
        ({"knapsack-unused": Rated(rating=1700.0, deviation=120.0)}, FRESH, 1400.0, 350.0),
        (HELD, Rated(rating=1450.0, deviation=300.0), 1364.5337609993617, 91.77266620240019),
    ],
)
def test_the_projection_answers_as_pinned(held, start, rating, deviation):
    """The rating moved by 1.6e-9 from the bisection's, which stopped that far
    from the root. The deviations are the secant's, in place of 400 seeded
    draws."""
    found = project(held, start, contest())

    assert found.rating == pytest.approx(rating, abs=1e-9)
    assert found.deviation == pytest.approx(deviation, abs=1e-9)


def drawn(held: dict[str, Rated], start: Rated, draws: int) -> float:
    """The projection's spread over draws of the abilities: the reference the
    secant is checked against, too slow to serve."""
    draw = random.Random(0)
    spread = []
    for _ in range(draws):
        # every technique no sitting reached shares the start's draw
        begun = draw.gauss(start.rating, start.deviation)
        ability = {t: begun for t in SHAPE.names}
        ability |= {t: draw.gauss(one.rating, one.deviation) for t, one in held.items()}
        spread.append(SHAPE.performance(ability, begun))
    return statistics.pstdev(spread)


SHAPE = _Shape.of(contest())
SURE_START = Rated(rating=1400.0, deviation=120.0)


@pytest.mark.parametrize(
    ("held", "start"),
    [
        (HELD, FRESH),
        (HELD, SURE_START),
        ({"greedy": Rated(rating=2100.0, deviation=80.0)}, FRESH),
        # math the weakest need of many problems, and far below the rest
        (
            {
                "greedy": Rated(rating=1900.0, deviation=60.0),
                "math": Rated(rating=1000.0, deviation=250.0),
                "dynamic-programming": Rated(rating=1700.0, deviation=100.0),
                "sorting": Rated(rating=1300.0, deviation=50.0),
            },
            SURE_START,
        ),
    ],
)
def test_the_secant_stays_near_the_drawn_spread(held, start):
    """The secant reads each ability's move alone, so a kink or a pair of
    abilities moving together escapes it: on 2026-11-30 it read 0-9% wider
    than 25,600 draws. A model change bending the projection further fails
    here."""
    assert project(held, start, contest()).deviation == pytest.approx(
        drawn(held, start, 1000), rel=0.12
    )


def test_an_empty_log_reads_no_problem(database, monkeypatch):
    """A fresh user's projection is the start's, so the corpus is not read."""
    monkeypatch.setattr("climb.measured.load_problems", lambda root: pytest.fail("read"))

    found = projected(database, USER)

    assert (found.rating, found.techniques) == (START, 0)

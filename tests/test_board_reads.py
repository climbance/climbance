from datetime import UTC, datetime, timedelta
from random import Random

import pytest
from helpers import browsing, seed_problem
from test_chance_to_solve import T0, cold_solve, rated
from test_corpus_views import a_corpus

from climb.attempt_claims import standing_attempt_claims
from climb.board import excluded, per_technique, stalest_first, ungrouped
from climb.log import AttemptLog, SittingStore, latest_by_attempt
from climb.measured import GAP, Logged, _abilities
from climb.mint import user_claim
from climb.problems import ProblemStore
from climb.projected import contest, project
from climb.ratings import RatingLog, standing_ratings
from climb.schema import Attempt, FailureMode, RetirementReason, SelfLabel
from climb.solution_claims import load_problems, named_heads, named_problems

USER = "u-4f9c2a"


def a_log(database) -> None:
    """Rated problems the user sat cold, practised problems with a claim and a
    label, a retired one, and served problems the log never names."""
    rated(database, "p1", ["knapsack"], score=1700.0)
    rated(database, "p2", ["greedy"], score=1300.0)
    for id, codes in (("p3", ["sorting"]), ("p4", ["math"]), ("p5", ["two-pointers"])):
        seed_problem(database, id=id, techniques=codes)
    for day in range(2):
        cold_solve(database, T0 + timedelta(days=day))
    ProblemStore(database).retire("p4", RetirementReason.DEFECTIVE)
    log = AttemptLog(database)
    for n, problem_id in enumerate(("p3", "p3", "p4", "p2")):
        at = T0 + timedelta(days=4 + n)
        one = Attempt(
            id=f"a{n}", user_id=USER, problem_id=problem_id, finished_at=at, solved=n % 2 == 0
        )
        log.append_attempt(one)
    log.append_claim(user_claim("a1", ["binary-search"]))
    log.append_self_label(SelfLabel(id="l1", created_at=T0, attempt_id="a0", mode=FailureMode.RUST))


def whole_corpus_board(database) -> dict:
    """The board as the route read it before: from every problem."""
    log = AttemptLog(database)
    attempts = log.attempts(USER)
    problems = {one.id: one for one in load_problems(database)}
    claims = standing_attempt_claims(log.claims(USER))
    rows = per_technique(attempts, problems, claims)
    served = {
        code for problem in problems.values() if problem.served for code in problem.techniques
    }
    return {
        "rows": [
            row.model_dump(mode="json", exclude={"judged", "ability"})
            for row in stalest_first(rows, served)
        ],
        "ungrouped": len(ungrouped(attempts, problems, claims)),
        "excluded": len(excluded(attempts, problems)),
    }


def whole_corpus_projection(database) -> dict:
    """The projection as it read before: every rating and every problem."""
    log = AttemptLog(database)
    read = Logged(
        stands=standing_ratings(RatingLog(database).ratings()),
        problems={one.id: one for one in load_problems(database)},
        attempts=log.attempts(USER),
        sittings=SittingStore(database).all(USER),
        ran=[],
        claims=standing_attempt_claims(log.claims(USER)),
        labels=latest_by_attempt(log.self_labels(USER)),
    )
    held, start = _abilities(read, datetime.now(UTC), GAP)
    return project({key: one for key, (one, _) in held.items()}, start, contest()).model_dump()


def test_the_board_and_the_projection_read_as_from_the_whole_corpus(database):
    """Each reads the problems the user's log names by id, and the served
    techniques from the view, and answers as the reads of every problem did."""
    a_log(database)
    client = browsing(database, USER)

    board = client.get("/api/board").json()
    projection = client.get("/api/projection").json()

    rows = [
        {k: v for k, v in row.items() if k not in ("judged", "ability")} for row in board["rows"]
    ]
    assert {"rows": rows, "ungrouped": board["ungrouped"], "excluded": board["excluded"]} == (
        whole_corpus_board(database)
    )
    assert board["excluded"] == 1 and len(rows) > 4
    assert projection == pytest.approx(whole_corpus_projection(database), abs=1e-6)
    assert projection["techniques"] > 0


@pytest.mark.parametrize("seed", range(3))
def test_the_named_heads_carry_what_the_whole_problems_do(database, seed):
    """The replay reads a served problem's codes and standing score from
    `served_problems`, and reads only a retired one's apart, where the view
    holds no row."""
    a_corpus(database, Random(seed))
    ids = [one.id for one in load_problems(database)]
    ProblemStore(database).retire(ids[1], RetirementReason.COPIED)

    def read(found) -> dict:
        return {one.id: (one.techniques, one.defective, one.served) for one in found}

    heads, scores = named_heads(database, ids)
    stands = standing_ratings(RatingLog(database).for_problems(ids))

    assert read(heads) == read(named_problems(database, ids))
    assert {id: (one.score, one.deviation) for id, one in scores.items()} == {
        id: (one.score, one.deviation) for id, one in stands.items()
    }

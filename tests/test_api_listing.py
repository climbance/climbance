import pytest
from helpers import browsing, seed_problem

from climb.log import AttemptLog
from climb.problems import ProblemStore
from climb.schema import Attempt, RetirementReason

USER = "u-4f9c2a"


@pytest.fixture
def client(database):
    seed_problem(database, id="p-a", techniques=["greedy", "sorting"], difficulty="easy")
    seed_problem(database, id="p-b", techniques=["greedy"], difficulty="hard")
    seed_problem(database, id="p-c", techniques=["knapsack"], difficulty="hard")
    return browsing(database, USER)


def attempted(root, id: str, problem_id: str, *, user_id: str = USER, **fields) -> None:
    AttemptLog(root).append_attempt(
        Attempt(
            id=id,
            user_id=user_id,
            problem_id=problem_id,
            finished_at="2026-09-01T10:00:00Z",
            solved=True,
            **fields,
        )
    )


def listing(client, **params):
    return client.get("/api/problems", params=params).json()


def ids(answer) -> list[str]:
    return [row["problem_id"] for row in answer["rows"]]


def test_a_listed_problem_names_its_techniques_and_no_statement(client):
    """The page filters by tag, so a listed problem names its techniques, and
    a technique's parent among them."""
    rows = listing(client)["rows"]

    assert [(row["problem_id"], row["techniques"]) for row in rows] == [
        ("p-a", ["greedy", "sorting"]),
        ("p-b", ["greedy"]),
        ("p-c", ["dynamic-programming", "knapsack"]),
    ]
    assert "statement" not in str(rows)


def test_a_retired_problem_is_not_listed(client, database):
    ProblemStore(database).retire("p-a", RetirementReason.DEFECTIVE)

    assert ids(listing(client)) == ["p-b", "p-c"]


def test_the_listing_counts_the_user_s_own_attempts_alone(client, database):
    attempted(database, "a1", "p-a")
    attempted(database, "a2", "p-a", user_id="u-b71e03")

    rows = {row["problem_id"]: row["attempt_count"] for row in listing(client)["rows"]}

    assert rows == {"p-a": 1, "p-b": 0, "p-c": 0}


def test_the_listing_offers_the_stalest_problem_first(client, database):
    """One ordering serves both listings: a technique's candidates are a
    filter over every problem."""
    attempted(database, "a1", "p-a")

    assert ids(listing(client)) == ["p-b", "p-c", "p-a"]


def test_overall_progress_counts_distinct_served_problems_across_filters(client, database):
    """Overall progress uses the same solve rule as each problem's row."""
    assert listing(client)["progress"] == {"total": 3, "attempted": 0, "solved": 0}
    attempted(database, "a1", "p-a")
    attempted(database, "a2", "p-a")
    attempted(database, "a3", "p-b", assistance="assisted")
    attempted(database, "a4", "p-b", restored=True)
    attempted(database, "a5", "p-b", user_id="u-b71e03")
    attempted(database, "a6", "p-c")
    ProblemStore(database).retire("p-c", RetirementReason.DEFECTIVE)

    answer = listing(client, difficulty="medium", page=2)
    assert answer["shown"] == 0
    assert answer["progress"] == {"total": 2, "attempted": 2, "solved": 1}


def test_a_problem_shows_carrying_any_tag_picked_at_any_difficulty_picked(client):
    """`web-app/pages/problems/listing/`: a second pick in one filter widens,
    and the two filters narrow."""
    answer = listing(client, technique=["sorting", "knapsack"], difficulty=["hard"])

    assert (ids(answer), answer["shown"]) == (["p-c"], 1)


def test_a_parent_technique_shows_the_problems_of_its_kinds(client):
    assert ids(listing(client, technique="dynamic-programming")) == ["p-c"]


def test_each_chip_counts_what_pressing_it_would_leave(client):
    answer = listing(client, technique="greedy", difficulty="hard")

    assert [(one["name"], one["count"], one["on"]) for one in answer["difficulties"]] == [
        ("easy", 1, False),
        ("medium", 0, False),
        ("hard", 1, True),
    ]
    assert [(one["name"], one["count"], one["on"]) for one in answer["tags"]] == [
        ("greedy", 1, True),
        ("dynamic-programming", 1, False),
        ("knapsack", 1, False),
        ("sorting", 0, False),
    ]


def test_the_tags_keep_the_whole_listing_s_order_so_no_chip_moves(client):
    answer = listing(client, difficulty="hard")

    assert [one["name"] for one in answer["tags"]] == [
        "greedy",
        "dynamic-programming",
        "knapsack",
        "sorting",
    ]


def test_the_listing_pages_twenty_rows_and_holds_a_page_past_the_end(database):
    """An attempted problem sorts after every one never attempted, so it
    closes the last page."""
    for n in range(44):
        seed_problem(database, id=f"p{n:02d}", techniques=["greedy"], difficulty="easy")
    client = browsing(database, USER)
    attempted(database, "a1", "p00")

    first = listing(client)
    last = listing(client, page=9)

    assert (first["page"], first["pages"], first["shown"]) == (1, 3, 44)
    assert ids(first) == [f"p{n:02d}" for n in range(1, 21)]
    assert (last["page"], ids(last)) == (3, [*(f"p{n:02d}" for n in range(41, 44)), "p00"])

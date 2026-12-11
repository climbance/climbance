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
            **({"finished_at": "2026-09-01T10:00:00Z", "solved": True} | fields),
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


def test_the_listing_orders_attempted_then_not_started_then_solved(database):
    """Attempted and solved problems each read the latest attempt first, and
    the problems never attempted read by id between them."""
    for one in ("p-a", "p-b", "p-c", "p-d", "p-e"):
        seed_problem(database, id=one, techniques=["greedy"], difficulty="easy")
    client = browsing(database, USER)
    attempted(database, "a1", "p-a", solved=False, finished_at="2026-09-01T10:00:00Z")
    attempted(database, "a2", "p-b", solved=False, finished_at="2026-09-03T10:00:00Z")
    attempted(database, "a3", "p-c", finished_at="2026-09-02T10:00:00Z")
    attempted(database, "a4", "p-d", finished_at="2026-09-04T10:00:00Z")

    assert ids(listing(client)) == ["p-b", "p-a", "p-e", "p-d", "p-c"]


def test_an_aided_solve_leaves_a_problem_attempted(client, database):
    """The status reads the same solve rule as each row's solved count."""
    attempted(database, "a1", "p-a", assistance="assisted")
    attempted(database, "a2", "p-b", restored=True)
    attempted(database, "a3", "p-c")

    answer = listing(client)
    assert [(one["name"], one["count"]) for one in answer["statuses"]] == [
        ("not-started", 0),
        ("attempted", 2),
        ("solved", 1),
    ]
    assert ids(listing(client, status="solved")) == ["p-c"]


def test_the_search_reads_the_title_case_blind_and_literally(database):
    seed_problem(database, id="p-a", techniques=["greedy"], title="Harbour Crane Shifts")
    seed_problem(database, id="p-b", techniques=["greedy"], title="100% Coverage")
    seed_problem(database, id="p-c", techniques=["greedy"], title="Coverage of 100 towers")
    client = browsing(database, USER)

    matches = listing(client, q="crane")
    assert ids(matches) == ["p-a"]
    assert matches["rows"][0]["slug"] == "harbour-crane-shifts"
    assert client.get("/api/random-problem", params={"q": "crane"}).json() == {
        "problem_id": "p-a",
        "slug": "harbour-crane-shifts",
    }
    assert ids(listing(client, q="100%")) == ["p-b"]
    assert listing(client, q="nothing like it")["shown"] == 0


def test_a_technique_chip_reads_the_technique_s_display_name(client):
    labels = {one["name"]: one["label"] for one in listing(client)["tags"]}

    assert labels["dynamic-programming"] == "Dynamic programming"
    assert labels["greedy"] == "Greedy"


def test_a_problem_shows_carrying_any_tag_picked_at_any_difficulty_picked(client):
    """`web-app/pages/problems/listing/`: a second pick in one filter widens,
    and the two filters narrow."""
    answer = listing(client, technique=["sorting", "knapsack"], difficulty=["hard"])

    assert (ids(answer), answer["shown"]) == (["p-c"], 1)


def test_a_parent_technique_shows_the_problems_of_its_kinds(client):
    assert ids(listing(client, technique="dynamic-programming")) == ["p-c"]


def test_each_chip_counts_what_pressing_it_would_leave(client, database):
    attempted(database, "a1", "p-b")
    answer = listing(client, technique="greedy", difficulty="hard", status="solved")

    assert [(one["name"], one["count"], one["on"]) for one in answer["difficulties"]] == [
        ("easy", 0, False),
        ("medium", 0, False),
        ("hard", 1, True),
    ]
    assert [(one["name"], one["count"], one["on"]) for one in answer["tags"]] == [
        ("greedy", 1, True),
        ("dynamic-programming", 0, False),
        ("knapsack", 0, False),
        ("sorting", 0, False),
    ]
    assert [(one["name"], one["count"], one["on"]) for one in answer["statuses"]] == [
        ("not-started", 0, False),
        ("attempted", 0, False),
        ("solved", 1, True),
    ]


def test_each_chip_carries_its_count_under_no_filter(client, database):
    """The page sizes a chip's count to its total, so no chip moves."""
    attempted(database, "a1", "p-b")
    answer = listing(client, technique="greedy", difficulty="hard", status="solved")

    totals = {
        kind: {one["name"]: one["total"] for one in answer[kind]}
        for kind in ("difficulties", "tags", "statuses")
    }
    assert totals == {
        kind: {one["name"]: one["count"] for one in listing(client)[kind]} for kind in totals
    }


def test_the_tags_keep_the_whole_listing_s_order_so_no_chip_moves(client):
    answer = listing(client, difficulty="hard")

    assert [one["name"] for one in answer["tags"]] == [
        "greedy",
        "dynamic-programming",
        "knapsack",
        "sorting",
    ]


def test_the_listing_pages_twenty_five_rows_and_holds_a_page_past_the_end(database):
    """A solved problem sorts after every one never attempted, so it closes
    the last page."""
    for n in range(54):
        seed_problem(database, id=f"p{n:02d}", techniques=["greedy"], difficulty="easy")
    client = browsing(database, USER)
    attempted(database, "a1", "p00")

    first = listing(client)
    last = listing(client, page=9)

    assert (first["page"], first["pages"], first["shown"]) == (1, 3, 54)
    assert ids(first) == [f"p{n:02d}" for n in range(1, 26)]
    assert (last["page"], ids(last)) == (3, [*(f"p{n:02d}" for n in range(51, 54)), "p00"])


def random_pick(client, **params):
    return client.get("/api/random-problem", params=params).json()["problem_id"]


def test_a_random_pick_leaves_solved_problems_out_unless_asked_for(client, database):
    attempted(database, "a1", "p-a")
    attempted(database, "a2", "p-b")

    answer = listing(client, technique="greedy")
    assert (answer["shown"], answer["pickable"]) == (2, 0)
    assert random_pick(client, technique="greedy") is None
    assert random_pick(client, technique="knapsack") == "p-c"
    assert random_pick(client, technique="greedy", difficulty="hard", status="solved") == "p-b"
    assert listing(client, status="solved")["pickable"] == 2

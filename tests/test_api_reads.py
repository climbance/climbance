from datetime import UTC, datetime

import pytest
from helpers import browsing, seed_problem

from climb.cards import CardStore
from climb.log import AttemptLog, CardRunLog
from climb.problems import ProblemStore
from climb.schema import (
    Attempt,
    Card,
    CardRun,
    Probe,
    Requirement,
    RetirementReason,
    Selector,
    Template,
)

USER = "u-4f9c2a"


@pytest.fixture
def client(database):
    seed_problem(database, id="p-greedy", techniques=["greedy", "sorting"])
    seed_problem(database, id="p-sorting", techniques=["sorting"])
    return browsing(database, USER)


def attempted(root, id: str, *, user_id: str = USER, problem_id: str = "p-greedy") -> None:
    AttemptLog(root).append_attempt(
        Attempt(
            id=id,
            user_id=user_id,
            problem_id=problem_id,
            finished_at="2026-09-01T10:00:00Z",
            solved=True,
        )
    )


def test_the_board_offers_every_technique_a_served_problem_carries(client, database):
    """The first sitting opens on an empty log, and a board of attempted
    techniques alone would offer nothing to pick."""
    attempted(database, "a1", problem_id="p-sorting")

    board = client.get("/api/board").json()

    assert [(row["technique"], row["attempt_count"]) for row in board["rows"]] == [
        ("greedy", 0),
        ("sorting", 1),
    ]
    assert (board["ungrouped"], board["excluded"]) == (0, 0)


def test_the_board_counts_the_user_s_own_attempts_alone(client, database):
    attempted(database, "a1", user_id="u-b71e03")

    rows = client.get("/api/board").json()["rows"]

    assert {row["technique"]: row["attempt_count"] for row in rows} == {"greedy": 0, "sorting": 0}


def test_a_sitting_with_no_submission_counts_for_nothing(client):
    """A clock started and never submitted against records that the user
    worked on the problem, not that they tried a solution."""
    client.post("/api/problems/p-sorting/sittings")

    rows = client.get("/api/board").json()["rows"]
    candidates = client.get("/api/techniques/sorting/candidates").json()

    assert {row["technique"]: row["attempt_count"] for row in rows} == {"greedy": 0, "sorting": 0}
    assert {row["problem_id"]: row["attempt_count"] for row in candidates} == {
        "p-greedy": 0,
        "p-sorting": 0,
    }


def test_an_untimed_attempt_counts_by_its_verdict(client, database):
    """A clock nobody started says nothing about speed, and the solve still
    counts."""
    attempted(database, "a1", problem_id="p-sorting")
    assert AttemptLog(database).attempts(USER)[0].time_to_solve_sec is None

    (row,) = [
        one for one in client.get("/api/board").json()["rows"] if one["technique"] == "sorting"
    ]

    assert (row["attempt_count"], row["solved_count"]) == (1, 1)


def a_card(slug: str, technique: str, *, templates=None) -> Card:
    return Card(
        id=f"minted-{slug}",
        slug=slug,
        technique=technique,
        module="algo",
        title=slug,
        trigger="a choice",
        brief="## Core idea",
        templates=templates
        or [Template(id=f"t-{slug}", slug="core", title="core", trigger="when", code="pass")],
        selector=Selector(technique=technique, size=3),
    )


def test_a_technique_s_cards_come_whole(client, database):
    """The optional template only says a card is covered without it, so the
    page receives it beside the core ones."""
    templates = [
        Template(id="t1", slug="core", title="core", trigger="when", code="def f(): pass"),
        Template(
            id="t2", slug="hard", title="hard", trigger="when", code="def f(): pass", optional=True
        ),
    ]
    CardStore(database).put(a_card("greedy-basic", "greedy", templates=templates))

    (card,) = client.get("/api/techniques/greedy/cards").json()

    assert [one["slug"] for one in card["templates"]] == ["core", "hard"]
    assert client.get("/api/techniques/sorting/cards").json() == []


def test_every_card_is_listed_by_technique_then_slug(client, database):
    """The cards list groups by technique, so the order it reads is that
    grouping."""
    store = CardStore(database)
    for slug, technique in (
        ("windows", "sliding-window"),
        ("on-answer", "binary-search"),
        ("basic", "binary-search"),
    ):
        store.put(a_card(slug, technique))

    listed = client.get("/api/cards").json()

    assert [(one["technique"], one["slug"]) for one in listed] == [
        ("binary-search", "basic"),
        ("binary-search", "on-answer"),
        ("sliding-window", "windows"),
    ]


def test_the_cards_are_listed_by_depth_then_slug(client, database):
    """`web-app/pages/cards/cards/`: the cards list reads the card graph by
    depth, the roots first. Each card still names the family its technique
    belongs to."""
    store = CardStore(database)
    store.put_all(
        [
            a_card("windows", "sliding-window").model_copy(
                update={"requires": [Requirement(card="hashing", template="core", used_by="core")]}
            ),
            a_card("knapsack-01", "knapsack"),
            a_card("hashing", "hashing"),
        ]
    )

    listed = client.get("/api/cards").json()

    assert [(one["depth"], one["slug"], one["family"]) for one in listed] == [
        (0, "hashing", "hashing"),
        (0, "knapsack-01", "dynamic-programming"),
        (1, "windows", "sliding-window"),
    ]


def test_a_listed_card_names_what_it_waits_on(client, database):
    """A card no run met leaves the cards above it waiting, and a root waits
    on nothing."""
    store = CardStore(database)
    store.put_all(
        [
            a_card("hashing", "hashing"),
            a_card("windows", "sliding-window").model_copy(
                update={"requires": [Requirement(card="hashing", template="core", used_by="core")]}
            ),
        ]
    )

    listed = {one["slug"]: one for one in client.get("/api/cards").json()}

    assert (listed["hashing"]["met"], listed["hashing"]["waiting"]) == (False, [])
    assert listed["windows"]["waiting"] == [{"slug": "hashing", "title": "hashing"}]


def test_catalogue_suggestions_rank_the_learners_next_cards(client, database):
    background = a_card("base", "heap")
    extension = a_card("route", "shortest-path").model_copy(
        update={"requires": [Requirement(card="base", template="core", used_by="core")]}
    )
    CardStore(database).put_all(
        [
            background,
            extension,
            a_card("hash", "hashing"),
            a_card("prim", "heap"),
            a_card("sort", "sorting"),
            a_card("stack", "stack"),
            a_card("subset", "knapsack"),
        ]
    )

    def shelf():
        rows = client.get("/api/cards").json()
        ranked = sorted(
            (row["suggestion_rank"], row["slug"])
            for row in rows
            if row["suggestion_rank"] is not None
        )
        assert [rank for rank, _ in ranked] == list(range(1, len(ranked) + 1))
        return [slug for _, slug in ranked]

    assert shelf() == ["base", "prim", "sort", "subset"]
    since = datetime(2026, 8, 1, tzinfo=UTC)
    CardRunLog(database).append(
        CardRun(
            id="r-base",
            user_id=USER,
            card_id=background.id,
            started_at=since,
            probes=[Probe(problem_id="p-greedy", assigned_at=since)],
        )
    )
    assert shelf() == ["hash", "prim", "sort", "subset"]
    attempted(database, "a-other", user_id="u-b71e03")
    assert shelf() == ["hash", "prim", "sort", "subset"]
    attempted(database, "a-base")
    assert shelf() == ["route", "hash", "sort", "subset"]

    rows = client.get("/api/cards").json()
    assert rows[-1]["slug"] == "route"  # catalogue order is still depth, then slug
    topics = {row["slug"]: row["topic_id"] for row in rows}
    assert topics["prim"] == topics["route"] == "graphs-trees"
    assert topics["base"] == "data-structures"
    assert topics["subset"] == "dynamic-programming"


def test_the_board_sends_the_cards_in_progress_the_most_recent_first(client, database):
    """`web-app/pages/practice/board/`: a started card is in progress, the
    latest started first, and stays off the cards offered to start."""
    store = CardStore(database)
    store.put_all([a_card("hashing", "hashing"), a_card("heap", "heap"), a_card("stack", "stack")])
    for slug, day in (("hashing", 1), ("heap", 5)):
        CardRunLog(database).append(
            CardRun(
                id=f"r-{slug}",
                user_id=USER,
                card_id=f"minted-{slug}",
                started_at=datetime(2026, 11, day, tzinfo=UTC),
            )
        )

    board = client.get("/api/board").json()

    assert [one["slug"] for one in board["in_progress"]] == ["heap", "hashing"]
    assert [one["slug"] for one in board["next"]] == ["stack"]


def test_the_board_offers_five_unlocked_cards_and_counts_the_rest(client, database):
    """The shallowest first, with no locked card and without the pick's card,
    which the pick's row already names."""
    roots = [a_card(f"root-{n}", f"root-{n}") for n in range(7)]
    locked = a_card("above", "sliding-window").model_copy(
        update={"requires": [Requirement(card="root-0", template="core", used_by="core")]}
    )
    CardStore(database).put_all([*roots, locked])

    board = client.get("/api/board").json()

    assert board["pick"]["card_slug"] == "root-0"
    assert [one["slug"] for one in board["next"]] == [f"root-{n}" for n in range(1, 6)]
    assert board["more"] == 1


def test_a_technique_s_cards_include_its_narrower_techniques(client, database):
    """The DP page offers the knapsack card, since solving knapsack is
    practising DP. Granularity follows teaching, so one technique carries
    several cards."""
    store = CardStore(database)
    for slug, technique in (
        ("linear", "dynamic-programming"),
        ("knapsack-01", "knapsack"),
        ("windows", "sliding-window"),
    ):
        store.put(a_card(slug, technique))

    listed = client.get("/api/techniques/dynamic-programming/cards").json()

    assert [one["slug"] for one in listed] == ["knapsack-01", "linear"]


def test_a_card_is_read_by_its_slug(client, database):
    """A re-seed keeps the slug, so a link to a card outlives the id the store
    minted."""
    CardStore(database).put(a_card("greedy-basic", "greedy"))

    studied = client.get("/api/cards/greedy-basic").json()

    assert studied["card"]["id"] == "minted-greedy-basic"
    # unstarted, and a row per template whether or not it was ever recalled
    assert studied["run"] is None
    assert [one["last_at"] for one in studied["recall"]] == [None]


def test_an_unknown_card_is_not_found(client):
    response = client.get("/api/cards/nope")

    assert (response.status_code, response.json()) == (404, {"detail": "no card nope"})


def test_a_candidate_carries_no_statement(client):
    """Opening the problem serves the statement, so the list stays a list of
    picks."""
    rows = client.get("/api/techniques/sorting/candidates").json()

    assert [row["problem_id"] for row in rows] == ["p-greedy", "p-sorting"]
    assert "statement" not in str(rows)


def test_a_candidate_carries_the_techniques_a_listed_problem_does(client):
    """A technique's problem reads as the same row the listing draws."""
    rows = client.get("/api/techniques/sorting/candidates").json()
    listed = {row["problem_id"]: row for row in client.get("/api/problems").json()["rows"]}

    assert [row["techniques"] for row in rows] == [
        listed[row["problem_id"]]["techniques"] for row in rows
    ]


def test_a_retired_problem_is_not_a_candidate(client, database):
    ProblemStore(database).retire("p-greedy", RetirementReason.DEFECTIVE)

    rows = client.get("/api/techniques/sorting/candidates").json()

    assert [row["problem_id"] for row in rows] == ["p-sorting"]


def test_the_candidates_count_the_user_s_own_attempts_alone(client, database):
    attempted(database, "a1")
    attempted(database, "a2", user_id="u-b71e03")

    rows = client.get("/api/techniques/greedy/candidates").json()

    assert [row["attempt_count"] for row in rows] == [1]


def test_a_picked_problem_is_read_by_its_id_alone(client):
    """A rung of a card's ladder reaches the same problem, so no technique
    names the path."""
    picked = client.get("/api/problems/p-greedy").json()

    assert (picked["title"], picked["techniques"]) == ("p-greedy", ["greedy", "sorting"])
    assert "statement" not in picked


def test_a_picked_problem_returns_its_stored_slug_after_a_title_edit(client, database):
    seed_problem(database, id="p-pair", title="Find the Pair", techniques=["greedy"])
    store = ProblemStore(database)
    problem = store.get("p-pair")
    assert problem is not None
    store.put(problem.model_copy(update={"title": "Find Two Numbers"}))

    response = client.get("/api/problems/p-pair")

    assert response.status_code == 200
    picked = response.json()
    assert (picked["problem_id"], picked["slug"], picked["title"]) == (
        "p-pair",
        "find-the-pair",
        "Find Two Numbers",
    )
    assert client.get("/api/problems/find-the-pair").json() == picked


def test_a_slug_reads_the_matching_problem_and_its_attempts(client, database):
    seed_problem(database, id="p-first", title="Pair", techniques=["sorting"])
    seed_problem(database, id="p-second", title="Pair", techniques=["greedy"])
    attempted(database, "a1", problem_id="p-second")
    attempted(database, "a2", user_id="u-b71e03", problem_id="p-second")

    picked = client.get("/api/problems/pair-2").json()
    assert picked == client.get("/api/problems/p-second").json()
    assert picked["attempt_count"] == 1
    assert picked["techniques"] == ["greedy"]
    assert client.get("/api/problems/pair").json()["attempt_count"] == 0


def test_a_picked_problem_counts_the_user_s_own_attempts_alone(client, database):
    attempted(database, "a1")
    attempted(database, "a2", user_id="u-b71e03")
    attempted(database, "a3", problem_id="p-sorting")

    picked = client.get("/api/problems/p-greedy").json()

    assert (picked["attempt_count"], picked["solved_count"]) == (1, 1)


def test_an_unknown_problem_is_not_found(client):
    response = client.get("/api/problems/nope")

    assert (response.status_code, response.json()) == (404, {"detail": "no problem nope"})


def test_a_retired_problem_is_read_at_its_own_url(client, database):
    """The listing names no retired problem, and a link kept from before the
    retirement opens the page the user's attempts sit on."""
    ProblemStore(database).retire("p-greedy", RetirementReason.DEFECTIVE)

    picked = client.get("/api/problems/p-greedy")

    assert picked.status_code == 200
    assert picked.json()["retired"] is True


def test_serving_the_statement_stores_no_sitting(client):
    """Opening a problem records nothing, so reading the statement is a GET."""
    served = client.get("/api/problems/p-sorting/statement").json()

    assert served["statement"] == "Given an array, return ..."
    assert served["timer"] is None


def test_beginning_stores_the_sitting_for_the_user(client):
    """A stored sitting is minted on its route, and a second tab's press
    reaches the same one."""
    begun = client.post("/api/problems/p-sorting/sittings").json()

    assert (begun["sitting"]["user_id"], begun["sitting"]["problem_id"]) == (USER, "p-sorting")
    again = client.post("/api/problems/p-sorting/sittings").json()
    assert again["sitting"]["id"] == begun["sitting"]["id"]


@pytest.mark.parametrize("opened", ["get statement", "post sittings"])
def test_serving_an_unknown_problem_is_not_found(client, opened):
    method, last = opened.split()
    assert client.request(method.upper(), f"/api/problems/nope/{last}").status_code == 404


@pytest.mark.parametrize("opened", ["get statement", "post sittings"])
def test_serving_a_retired_problem_is_refused(client, database, opened):
    ProblemStore(database).retire("p-sorting", RetirementReason.DEFECTIVE)

    method, last = opened.split()
    assert client.request(method.upper(), f"/api/problems/p-sorting/{last}").status_code == 409


def test_a_begun_sitting_is_read_back_by_its_id(client):
    """A reload of an assisted sitting's page, naming `?sitting=`, reaches the
    same statement."""
    begun = client.post("/api/problems/p-sorting/sittings").json()["sitting"]
    served = client.get("/api/problems/p-sorting/statement").json()
    again = client.get(f"/api/sittings/{begun['id']}").json()

    assert again["sitting"]["id"] == begun["id"]
    assert (again["statement"], again["signature"]) == (served["statement"], served["signature"])


def test_another_user_s_sitting_is_not_found(client, database):
    sitting_id = client.post("/api/problems/p-sorting/sittings").json()["sitting"]["id"]
    other = browsing(database, "u-b71e03")

    assert other.get(f"/api/sittings/{sitting_id}").status_code == 404


def test_the_board_says_the_user_has_not_acted_on_an_empty_log(client, database):
    """An empty log keeps the first-problem action available."""
    attempted(database, "a1", user_id="u-b71e03")

    assert client.get("/api/board").json()["acted"] is False


def test_a_sitting_with_no_submission_is_an_act(client):
    """Opening a sitting counts as activity before any submission."""
    client.post("/api/problems/p-sorting/sittings")

    assert client.get("/api/board").json()["acted"] is True

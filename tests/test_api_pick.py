from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from time import monotonic, sleep

import pytest
from helpers import browsing, seed_problem
from sqlalchemy import text
from test_ability import rated
from test_api_reads import a_card

from climb.api.card_reads import ListedCard
from climb.api.picks import Taken, taken
from climb.cards import CardStore
from climb.log import AttemptLog, CardRunLog, PredictionLog
from climb.schema import Attempt, CardRun, Requirement

USER = "u-4f9c2a"


def test_no_card_gives_no_pick(database):
    """With nothing to study, the board keeps its lists and serves no pick."""
    board = browsing(database, USER).get("/api/board").json()
    assert board["pick"] is None and board["offers"] == []


def test_the_board_lists_the_next_offer_under_the_pick(database):
    """Two cards in flight each offer a rung: one is the pick, and the other
    is listed under it, named as the pick is."""
    seed_problem(database, id="p-greedy", title="First Pick", techniques=["greedy"])
    seed_problem(database, id="p-sorting", techniques=["sorting"])
    CardStore(database).put_all([a_card("greedy", "greedy"), a_card("sorting", "sorting")])
    for slug in ("greedy", "sorting"):
        CardRunLog(database).append(
            CardRun(
                id=f"r-{slug}",
                user_id=USER,
                card_id=f"minted-{slug}",
                started_at=datetime(2026, 11, 1, tzinfo=UTC),
            )
        )

    board = browsing(database, USER).get("/api/board").json()

    assert board["pick"]["problem_slug"] == "first-pick"
    assert (board["pick"]["card_slug"], board["pick"]["problem_id"]) == ("greedy", "p-greedy")
    assert [(one["card_slug"], one["problem_id"]) for one in board["offers"]] == [
        ("sorting", "p-sorting")
    ]


def test_a_card_s_row_and_the_prediction_carry_the_technique_s_ability(database):
    """One solved sitting on a scored problem is one game: the card's row
    shows the ability, and taking the pick stores it."""
    CardStore(database).put(a_card("basic", "binary-search"))
    rated(database, "p1", ["binary-search"])
    AttemptLog(database).append_attempt(
        Attempt(
            id="a1",
            user_id=USER,
            problem_id="p1",
            finished_at=datetime(2026, 9, 1, 10, tzinfo=UTC),
            solved=True,
        )
    )
    client = browsing(database, USER)

    (row,) = client.get("/api/cards").json()
    taken = client.post("/api/pick", json={"card_slug": "basic"}).json()

    assert row["ability"]["games"] == 1 and row["ability"]["rating"] > 1500
    assert (taken["ability"], taken["ability_deviation"]) == pytest.approx(
        (row["ability"]["rating"], row["ability"]["deviation"])
    )


def test_a_card_whose_technique_has_no_game_shows_no_ability(database):
    """The start is a prior, and says nothing about the technique."""
    CardStore(database).put(a_card("basic", "binary-search"))

    (row,) = browsing(database, USER).get("/api/cards").json()

    assert row["ability"] is None


def test_the_pick_starts_the_shallowest_unlocked_card(database):
    """With nothing in flight, the pick offers a new card, a root first."""
    root = a_card("basic", "binary-search")
    above = a_card("on-answer", "binary-search").model_copy(
        update={"requires": [Requirement(card="basic", template="core", used_by="core")]}
    )
    CardStore(database).put_all([root, above])

    picked = browsing(database, USER).get("/api/board").json()["pick"]

    assert (picked["rank"], picked["act"], picked["card_slug"]) == (5, "start", "basic")
    assert picked["card_title"] == "basic" and picked["problem_id"] is None


def test_taking_the_pick_stores_its_prediction_once(database):
    """A second take before any outcome returns the first prediction."""
    CardStore(database).put(a_card("basic", "binary-search"))
    client = browsing(database, USER)

    first = client.post("/api/pick", json={"card_slug": "basic"}).json()
    again = client.post("/api/pick", json={"card_slug": "basic"}).json()

    assert first["id"] == again["id"]
    assert (first["act"], first["rank"], first["ability"]) == ("start", 5, None)
    assert first["fsrs_settings"] and first["ability_settings"]
    assert first["execution_settings"] is None
    assert len(PredictionLog(database).for_user(USER)) == 1


def test_overlapping_takes_return_one_prediction(database):
    """An overlapping take sees the prediction when the first take commits."""
    CardStore(database).put(a_card("basic", "binary-search"))
    client = browsing(database, USER)
    with ThreadPoolExecutor(max_workers=1) as pool:
        with database.transaction(), database.begin() as conn:
            first = taken(database, USER, Taken(card_slug="basic"))
            second = pool.submit(client.post, "/api/pick", json={"card_slug": "basic"})
            # Hold the first prediction uncommitted until the second request
            # either finishes or waits for this transaction in Postgres.
            blocked = text(
                "SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted "
                "AND pg_backend_pid() = ANY(pg_blocking_pids(pid)))"
            )
            deadline = monotonic() + 10
            while not second.done() and not conn.scalar(blocked):
                assert monotonic() < deadline, "the overlapping take never reached the store"
                sleep(0.01)
        reply = second.result(timeout=10)
    assert reply.status_code == 200
    assert reply.json()["id"] == first.id
    assert PredictionLog(database).for_user(USER) == [first]


def test_a_pick_the_board_no_longer_shows_is_refused(database):
    """A prediction about an act the schedule did not choose would mislead."""
    CardStore(database).put(a_card("basic", "binary-search"))

    taken = browsing(database, USER).post("/api/pick", json={"card_slug": "other"})

    assert taken.status_code == 409
    assert PredictionLog(database).for_user(USER) == []


def test_each_started_card_s_row_carries_its_next_step_in_the_pick_s_order(database):
    """The cards list and the board's cards name each card's first offer and
    its place, and list both cards under Continue studying."""
    seed_problem(database, id="p-greedy", techniques=["greedy"])
    seed_problem(database, id="p-sorting", techniques=["sorting"])
    CardStore(database).put_all([a_card("greedy", "greedy"), a_card("sorting", "sorting")])
    for slug in ("greedy", "sorting"):
        CardRunLog(database).append(
            CardRun(
                id=f"r-{slug}",
                user_id=USER,
                card_id=f"minted-{slug}",
                started_at=datetime(2026, 11, 1, tzinfo=UTC),
            )
        )
    client = browsing(database, USER)

    for read in (client.get("/api/cards").json(), client.get("/api/board").json()["cards"]):
        rows = [ListedCard.model_validate(one) for one in read]
        steps = {
            one.slug: (one.next_step_order, one.next_step and one.next_step.problem_id)
            for one in rows
            if one.continue_studying
        }
        assert steps == {"greedy": (0, "p-greedy"), "sorting": (1, "p-sorting")}

import pytest
from helpers import browsing
from matching import card, seeded, template
from sqlalchemy import event

USER = "u-4f9c2a"
LOWER = "def solve(xs, target):\n    return xs.index(target)\n"
CASES = [{"args": [[1, 2, 3], 2], "expected": 1}]


def cards(count: int) -> list[dict]:
    return [
        card(
            f"card-{n}",
            templates=[template(f"form-{n}", code=LOWER, cases=CASES)],
        )
        for n in range(count)
    ]


def queries(database, client, path: str) -> int:
    sent = []
    listen = lambda *_: sent.append(1)  # noqa: E731
    event.listen(database.engine, "after_cursor_execute", listen)
    try:
        assert client.get(path).status_code == 200
    finally:
        event.remove(database.engine, "after_cursor_execute", listen)
    return len(sent)


@pytest.mark.parametrize("path", ["/api/cards", "/api/pick"])
def test_a_read_sends_as_many_queries_for_three_cards_as_for_one(database, path):
    """The user's runs and recalls are read once per request: a query per card
    cost each route 58 of its 140 on 29 cards."""
    seeded(database, *cards(1))
    client = browsing(database, USER)
    one = queries(database, client, path)

    seeded(database, *cards(3))

    assert queries(database, client, path) == one


def test_a_start_and_a_recall_reach_the_next_cards_read(database):
    """Read for every card at once, each card still gets its own run and its
    own recalls."""
    seeded(database, *cards(2))
    client = browsing(database, USER)

    assert client.post("/api/cards/card-1/runs").status_code == 200
    client.post("/api/cards/card-0/recall/form-0", json={"code": LOWER})

    listed = {one["slug"]: one["status"] for one in client.get("/api/cards").json()}
    assert listed["card-1"]["started_at"] is not None
    assert listed["card-0"]["started_at"] is None
    assert [one["last_at"] is not None for one in listed["card-0"]["recall"]] == [True]
    assert [one["last_at"] for one in listed["card-1"]["recall"]] == [None]

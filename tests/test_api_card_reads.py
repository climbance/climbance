import pytest
from helpers import T0, browsing
from matching import card, problem, seeded, stored, template
from sqlalchemy import event

from climb.api.card_reads import Recalled, RecallReading, _marks, _status
from climb.graduation import Waits
from climb.ladder import CardState
from climb.pick import CardReading, in_progress
from climb.schema import Hint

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


def statements(database, client, path: str) -> list[str]:
    sent: list[str] = []
    listen = lambda _c, _r, statement, *_: sent.append(statement)  # noqa: E731
    event.listen(database.engine, "after_cursor_execute", listen)
    try:
        assert client.get(path).status_code == 200
    finally:
        event.remove(database.engine, "after_cursor_execute", listen)
    return sent


def queries(database, client, path: str) -> int:
    return len(statements(database, client, path))


@pytest.mark.parametrize("path", ["/api/cards", "/api/board"])
def test_a_read_sends_as_many_queries_for_three_cards_as_for_one(database, path):
    """The user's runs and recalls are read once per request: a query per card
    cost each route 58 of its 140 on 29 cards."""
    seeded(database, *cards(1))
    client = browsing(database, USER)
    one = queries(database, client, path)

    seeded(database, *cards(3))

    assert queries(database, client, path) == one


@pytest.mark.parametrize("path", ["/api/cards", "/api/board"])
def test_a_cards_not_started_are_counted_once_per_corpus_version(database, path):
    """A card not started is counted once per corpus version, shared by every
    user, so a user who started none reads no ladder rows past the first."""
    seeded(database, *cards(2))
    client = browsing(database, USER)

    def ladder_reads() -> int:
        sent = statements(database, client, path)
        # the ladders' queries alone read their specs as a recordset
        return sum("jsonb_to_recordset" in one for one in sent)

    assert ladder_reads() > 0
    assert ladder_reads() == 0
    assert client.post("/api/cards/card-1/runs").status_code == 200
    assert ladder_reads() > 0


def test_a_card_not_started_carries_the_rungs_a_start_draws(database):
    """The row of a card not started names its ladder's size, and a started
    card's count is its status's ladder alone."""
    seeded(database, *cards(2))
    stored(database, *(problem(f"p-{n}", techniques=["sliding-window"]) for n in range(3)))
    client = browsing(database, USER)
    assert client.post("/api/cards/card-1/runs").status_code == 200

    listed = {one["slug"]: one for one in client.get("/api/cards").json()}

    assert listed["card-0"]["rungs"] == 3
    assert listed["card-1"]["rungs"] is None
    assert listed["card-1"]["status"]["ladder"]["rungs"] == 3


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
    assert [one["reading"] for one in listed["card-0"]["recall"]] == ["clean"]
    # no form of it recalled, so it carries no marks
    assert listed["card-1"]["recall"] == []


def test_a_rows_marks_read_each_template_once_one_was_recalled(database):
    """The cards list sends marks, not templates: none before a first recall,
    then one per template in the card's order, `read` where no case checks
    it."""
    slugs = ("read", "never", "failed", "hinted", "clean")
    (held,) = seeded(
        database,
        card(
            "c-a",
            templates=[
                template(slug, code=LOWER, cases=[] if slug == "read" else CASES) for slug in slugs
            ],
        ),
    )

    def recalled(at: int, last: bool, verified: bool = False, *hints: Hint) -> Recalled:
        return Recalled(
            template_id=held.templates[at].id,
            last_at=T0 if last else None,
            hints=list(hints),
            verified=verified,
        )

    assert _marks(held, [recalled(at, False) for at in range(5)]) == []
    rows = [
        recalled(0, False),
        recalled(1, False),
        recalled(2, True),
        recalled(3, True, True, Hint.NOTES),
        recalled(4, True, True),
    ]
    assert [mark.reading for mark in _marks(held, rows)] == list(RecallReading)


def test_a_status_names_each_lapsed_form_by_its_title(database):
    """The row holds no template, so the lapse carries the title the card step
    names, in the card's order."""
    (held,) = seeded(database, card("c-a", templates=[template("one"), template("two")]))
    first, second = held.templates
    read = CardReading(
        card=held,
        depth=0,
        locked=False,
        run=None,
        rungs=[],
        state=CardState.LAPSED,
        next=None,
        waits=Waits(lapses={second.id: T0, first.id: T0}),
    )

    status = _status(read, None, [], [])

    assert [(one.title, one.at) for one in status.lapses] == [("one", T0), ("two", T0)]
    assert (status.checks, status.probe_left) == ([], False)


def test_a_lapsed_card_is_in_progress_and_a_graduated_one_is_not():
    """A lapse leaves a recall waiting, and a kept card nothing to continue."""
    assert [state.value for state in CardState if in_progress(state)] == [
        "acquiring",
        "consolidating",
        "lapsed",
    ]

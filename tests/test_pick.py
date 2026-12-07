from datetime import UTC, datetime, timedelta

from fsrs import Rating
from helpers import make_problem

from climb.graduation import Next, NextKind
from climb.knowledge.schedule import Review
from climb.ladder import CardState, Rung
from climb.pick import Act, CardReading, Rank, continues, listed, next_steps, offers, pick
from climb.schema import Attempt, Card, CardRun, Probe, Selector, Template

NOW = datetime(2026, 3, 1, 9, tzinfo=UTC)
DAY = timedelta(days=1)


def card(slug: str) -> Card:
    return Card(
        id=f"c-{slug}",
        slug=slug,
        technique="binary-search",
        module="algo",
        title=slug,
        trigger="a sorted range",
        brief="## Core idea\n\nHalve it.",
        templates=[Template(id=f"t-{slug}", slug="form", title="Form", trigger="t", code="...")],
        selector=Selector(technique="binary-search", size=5),
    )


def reading(slug: str, state: CardState, **fields) -> CardReading:
    return CardReading(
        card=card(slug),
        depth=fields.pop("depth", 0),
        locked=fields.pop("locked", False),
        run=fields.pop("run", None),
        rungs=fields.pop("rungs", []),
        state=state,
        next=fields.pop("next", None),
        ability=fields.pop("ability", None),
    )


def check(slug: str, opens: datetime, owed: datetime) -> Next:
    return Next(kind=NextKind.CHECK, template_id=f"t-{slug}", opens=opens, owed=owed)


def due(slug: str, at: datetime) -> Next:
    return Next(kind=NextKind.RECALL, template_id=f"t-{slug}", opens=at)


RUNG = make_problem("rung-1")
WRITTEN = make_problem("written-1", target_technique=None, target_template_id="t-kept")

OWED = reading("owed", CardState.CONSOLIDATING, next=check("owed", NOW - 6 * DAY, NOW - DAY))
OPEN = reading("open", CardState.LAPSED, next=check("open", NOW - DAY, NOW + DAY))
KEPT = reading("kept", CardState.GRADUATED, next=due("kept", NOW - DAY))
LEARNING = reading(
    "learning",
    CardState.ACQUIRING,
    rungs=[Rung(problem=RUNG, templates=[], required=True)],
)
FRESH = reading("fresh", CardState.NOT_STARTED)
PROBLEMS = [RUNG, WRITTEN]


def offered(readings, *, attempts=(), reviews=None) -> list:
    return offers(readings, reviews or {}, PROBLEMS, list(attempts), NOW)


def test_each_rank_is_served_before_the_next():
    """Owed check, open check, due review, rung; no new card while owed."""
    found = offered([FRESH, LEARNING, KEPT, OPEN, OWED])
    assert [(one.rank, one.card_slug) for one in found] == [
        (Rank.OWED_CHECK, "owed"),
        (Rank.OPEN_CHECK, "open"),
        (Rank.DUE_REVIEW, "kept"),
        (Rank.RUNG, "learning"),
    ]


def test_the_board_lists_three_offers_under_the_pick():
    """The pick is left out, and the fourth offer under it is not listed."""
    second = reading("second", CardState.LAPSED, next=check("second", NOW - DAY, NOW + DAY))
    found = offered([LEARNING, KEPT, OPEN, OWED, second])
    assert [one.card_slug for one in listed(found)] == ["open", "second", "kept"]


def test_a_new_card_is_listed_under_no_pick():
    """Starting a card is a choice among cards, offered as the pick alone."""
    found = offered([LEARNING, FRESH])
    assert [one.rank for one in found] == [Rank.RUNG, Rank.NEW_CARD]
    assert listed(found) == []


def test_a_check_is_served_as_a_recall():
    """Graduation reads a recall, so a check is never a sitting."""
    first = pick([OPEN], {}, PROBLEMS, [], NOW)
    assert first is not None and (first.act, first.template_id) == (Act.RECALL, "t-open")


def test_a_due_review_is_a_sitting_on_an_unsolved_problem_written_for_it():
    """A problem the user has not seen comes before a recall."""
    first = pick([KEPT], {}, PROBLEMS, [], NOW)
    assert first is not None and (first.act, first.problem_id) == (Act.SITTING, "written-1")


def test_a_due_review_with_no_unsolved_problem_is_a_recall():
    """A template whose problems are all solved falls back to its recall."""
    solved = Attempt(
        id="a1", user_id="u-4f9c2a", problem_id="written-1", finished_at=NOW - DAY, solved=True
    )
    first = pick([KEPT], {}, PROBLEMS, [solved], NOW)
    assert first is not None and (first.act, first.problem_id) == (Act.RECALL, None)


def test_two_cards_in_flight_hold_back_a_new_card():
    """An acquiring card and one with its check open fill the cap."""
    second = reading("second", CardState.CONSOLIDATING, next=check("second", NOW - DAY, NOW + DAY))
    assert Rank.NEW_CARD not in {one.rank for one in offered([LEARNING, second, FRESH])}


def test_a_card_waiting_for_its_check_holds_no_slot():
    """The waiting card is not counted, so a new card is offered."""
    waiting = reading(
        "waiting", CardState.CONSOLIDATING, next=check("waiting", NOW + DAY, NOW + 3 * DAY)
    )
    assert offered([LEARNING, waiting, FRESH])[-1].rank is Rank.NEW_CARD


def test_an_owed_check_freezes_new_cards():
    """Below the cap, a new card still waits while a check is owed."""
    assert Rank.NEW_CARD not in {one.rank for one in offered([OWED, FRESH])}


def test_an_overdue_review_freezes_nothing():
    """A review long past due still lets a new card in."""
    late = reading("late", CardState.GRADUATED, next=due("late", NOW - 40 * DAY))
    assert offered([late, FRESH])[-1].rank is Rank.NEW_CARD


def test_a_locked_card_is_never_offered():
    """Only an unlocked card not started is a new card."""
    assert offered([reading("shut", CardState.NOT_STARTED, locked=True)]) == []


def test_a_new_card_is_the_shallowest():
    """Depth orders the new cards, the roots first."""
    deep = reading("deep", CardState.NOT_STARTED, depth=2)
    root = reading("root", CardState.NOT_STARTED, depth=0)
    assert offered([deep, root])[0].card_slug == "root"


def test_a_consolidating_card_offers_its_probe_until_one_is_solved():
    """Graduation needs a solved probe, ranked with the rungs."""
    probe = make_problem("probe-1")
    run = CardRun(
        id="r1",
        user_id="u-4f9c2a",
        card_id="c-probing",
        started_at=NOW - 9 * DAY,
        probes=[Probe(problem_id="probe-1", assigned_at=NOW - 9 * DAY)],
    )
    probing = reading(
        "probing", CardState.CONSOLIDATING, run=run, next=check("probing", NOW + DAY, NOW + 3 * DAY)
    )
    found = offers([probing], {}, [probe], [], NOW)
    assert [(one.rank, one.problem_id) for one in found] == [(Rank.RUNG, "probe-1")]
    retired = make_problem("probe-1", status="retired", retired_reason="copied")
    assert offers([probing], {}, [retired], [], NOW) == []
    solved = Attempt(
        id="a1", user_id="u-4f9c2a", problem_id="probe-1", finished_at=NOW - DAY, solved=True
    )
    assert offers([probing], {}, [probe], [solved], NOW) == []


def test_a_tie_breaks_on_the_lowest_recall_probability():
    """Of two open checks, the form closer to being lost comes first."""
    fading = reading("fading", CardState.CONSOLIDATING, next=check("fading", NOW - DAY, NOW + DAY))
    fresh = reading(
        "fresh-check", CardState.CONSOLIDATING, next=check("fresh-check", NOW - DAY, NOW + DAY)
    )
    reviews = {
        "t-fading": [Review(NOW - 20 * DAY, Rating.Good)],
        "t-fresh-check": [Review(NOW - 2 * DAY, Rating.Good)],
    }
    assert offered([fresh, fading], reviews=reviews)[0].card_slug == "fading"


def test_a_tie_then_breaks_on_the_lowest_ability():
    """At one depth the weaker technique comes first, one with no game first."""
    strong = reading("strong", CardState.NOT_STARTED, ability=1900.0)
    weak = reading("weak", CardState.NOT_STARTED, ability=1200.0)
    unknown = reading("unknown", CardState.NOT_STARTED)
    assert [one.card_slug for one in offered([strong, weak, unknown])] == [
        "unknown",
        "weak",
        "strong",
    ]


def test_a_kept_card_with_a_due_review_is_continued_and_stays_kept():
    """The review lists the card under Continue studying, and the card's state
    still reads graduated, so every count of kept cards still holds it."""
    (_, step) = next_steps(offered([KEPT]))["kept"]
    assert step.rank is Rank.DUE_REVIEW and continues(KEPT.state, step)
    assert KEPT.state is CardState.GRADUATED
    assert not continues(CardState.GRADUATED, None)


def test_a_card_in_wait_offers_its_probe_as_its_next_step():
    """A check not yet open leaves a probe to do now, which the row shows in
    place of the day the check opens."""
    probe = make_problem("probe-1")
    run = CardRun(
        id="r1",
        user_id="u-4f9c2a",
        card_id="c-waiting",
        started_at=NOW - 9 * DAY,
        probes=[Probe(problem_id="probe-1", assigned_at=NOW - 9 * DAY)],
    )
    waiting = reading(
        "waiting", CardState.CONSOLIDATING, run=run, next=check("waiting", NOW + DAY, NOW + 3 * DAY)
    )
    (_, step) = next_steps(offers([waiting], {}, [probe], [], NOW))["waiting"]
    assert (step.probe, step.problem_id) == (True, "probe-1")


def test_the_next_steps_follow_the_pick_s_order():
    """Continue studying orders its rows by the pick's own order, and a new
    card's start is no card's step."""
    steps = next_steps(offered([FRESH, LEARNING, KEPT, OPEN, OWED]))
    assert sorted(steps, key=lambda slug: steps[slug][0]) == ["owed", "open", "kept", "learning"]

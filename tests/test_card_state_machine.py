import tomllib
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from helpers import make_problem
from hypothesis import given, settings
from hypothesis import strategies as st

from climb.graduation import reading, slips
from climb.ladder import CardState, Rung
from climb.schema import (
    Attempt,
    Card,
    CardRun,
    CaseOutcome,
    CaseResult,
    Cause,
    FailureMode,
    Hint,
    Probe,
    RecallAttempt,
    Selector,
    Template,
    TemplateCase,
)

MODEL = Path(__file__).resolve().parent.parent / "docs" / "architecture" / "model.toml"
MACHINE = next(
    one for one in tomllib.loads(MODEL.read_text())["machine"] if one["id"] == "card-state"
)
DECLARED = {(one["from"], one["to"]) for one in MACHINE["transitions"]}

USER = "u-4f9c2a"
T0 = datetime(2026, 1, 5, 9, tzinfo=UTC)
# an event sits this long after the one before it: inside one sitting, the
# same day, the next day, past a check's opening, past a review's due time
GAPS = [
    timedelta(minutes=20),
    timedelta(hours=2),
    timedelta(days=1),
    timedelta(days=4),
    timedelta(days=12),
]
SITTING, HOURS, DAY, CHECK, LONG = range(len(GAPS))
PROBLEMS = {
    "p1": make_problem("p1", target_technique=None, target_template_id="t1"),
    "p2": make_problem("p2", target_technique=None, target_template_id="t2"),
    "p3": make_problem("p3"),
    "p4": make_problem("p4", target_technique=None, target_template_id="t1"),
    "probe": make_problem("probe"),
    "written": make_problem("written", target_technique=None, target_template_id="t1"),
}

type Event = tuple


def card(recallable: int) -> Card:
    """Two templates, the first `recallable` of them carrying cases."""

    def template(n: int) -> Template:
        cases = [TemplateCase(args=[], expected=0)] if n <= recallable else []
        return Template(
            id=f"t{n}", slug=f"form-{n}", title=f"Form {n}", trigger="t", code="...", cases=cases
        )

    return Card(
        id="c1",
        slug="card",
        technique="binary-search",
        module="algo",
        title="Card",
        trigger="a sorted range",
        brief="## Core idea\n\nHalve it.",
        templates=[template(1), template(2)],
        selector=Selector(technique="binary-search", size=5),
    )


def states(recallable: int, events: list[Event]) -> list[CardState]:
    """The card state before any event, then after each one. The ladder holds
    two required rungs and an optional one, and `join` adds a third required."""
    held = card(recallable)
    now = T0
    run: CardRun | None = None
    attempts: list[Attempt] = []
    recalls: list[RecallAttempt] = []
    labels: dict[str, FailureMode] = {}
    diagnosed: dict[str, Cause] = {}
    joined: datetime | None = None
    found = [CardState.NOT_STARTED]
    for n, (gap, kind, *rest) in enumerate(events):
        now += GAPS[gap]
        if kind == "start" and run is None:
            run = CardRun(
                id="r1",
                user_id=USER,
                card_id="c1",
                started_at=now,
                probes=[Probe(problem_id="probe", assigned_at=now)],
            )
        elif kind == "attempt":
            attempts.append(
                Attempt(
                    id=f"a{n}", user_id=USER, problem_id=rest[0], finished_at=now, solved=rest[1]
                )
            )
        elif kind == "recall" and any(one.id == rest[0] and one.cases for one in held.templates):
            recalls.append(
                RecallAttempt(
                    id=f"r{n}",
                    created_at=now,
                    user_id=USER,
                    card_id="c1",
                    template_id=rest[0],
                    code="def solve(): ...",
                    cap_ms=1000,
                    runner="local",
                    hints=[Hint.NOTES] if rest[2] else [],
                    results=[
                        CaseResult(
                            case_id="k1",
                            outcome=CaseOutcome.PASSED if rest[1] else CaseOutcome.WRONG,
                            elapsed_ms=1,
                        )
                    ],
                )
            )
        elif kind == "label" and attempts:
            labels[attempts[rest[0] % len(attempts)].id] = rest[1]
        elif kind == "diagnosis" and attempts:
            diagnosed[attempts[rest[0] % len(attempts)].id] = rest[1]
        elif kind == "join":
            joined = joined or now
        since = run.started_at if run else None
        done = {
            one.problem_id
            for one in attempts
            if since and one.solved_unaided and one.finished_at >= since
        }
        rungs = [
            Rung(problem=PROBLEMS["p1"], templates=["t1"], required=True, solved="p1" in done),
            Rung(problem=PROBLEMS["p2"], templates=["t2"], required=True, solved="p2" in done),
            Rung(problem=PROBLEMS["p3"], templates=[], required=False, solved="p3" in done),
        ]
        if joined:
            added = Rung(
                problem=PROBLEMS["p4"],
                templates=["t1"],
                required=True,
                solved="p4" in done,
                joined=joined,
            )
            rungs.append(added)
        slipped = slips(attempts, PROBLEMS, labels, diagnosed)
        found.append(reading(held, run, rungs, attempts, PROBLEMS, recalls, slipped)[0])
    return found


LADDER: list[Event] = [
    (HOURS, "start"),
    (HOURS, "attempt", "p1", True),
    (HOURS, "attempt", "p2", True),
]
GRADUATED: list[Event] = [
    *LADDER,
    (HOURS, "attempt", "probe", True),
    (CHECK, "recall", "t1", True, False),
    (SITTING, "recall", "t2", True, False),
]
FAILED_SITTING: list[Event] = [*GRADUATED, (DAY, "attempt", "written", False)]
LAPSED: list[Event] = [*GRADUATED, (DAY, "recall", "t1", False, False)]
# each log's last event makes the change of state named, on a card with that
# many recallable templates
EXAMPLES: list[tuple[str, str, int, list[Event]]] = [
    ("not_started", "acquiring", 2, LADDER[:1]),
    ("acquiring", "consolidating", 2, LADDER),
    (
        "acquiring",
        "graduated",
        0,
        [LADDER[0], (HOURS, "attempt", "probe", True), *LADDER[1:]],
    ),
    ("consolidating", "acquiring", 2, [*LADDER, (DAY, "join")]),
    ("consolidating", "graduated", 2, GRADUATED),
    ("graduated", "lapsed", 2, LAPSED),
    ("graduated", "lapsed", 2, FAILED_SITTING),
    ("lapsed", "graduated", 2, [*LAPSED, (LONG, "recall", "t1", True, False)]),
    ("lapsed", "graduated", 2, [*FAILED_SITTING, (HOURS, "label", 3, FailureMode.SYNTAX)]),
    ("lapsed", "graduated", 2, [*FAILED_SITTING, (HOURS, "diagnosis", 3, Cause.SLIP)]),
    ("lapsed", "graduated", 2, [*FAILED_SITTING, (SITTING, "attempt", "written", True)]),
]


def test_the_machine_declares_the_engine_s_card_states():
    """The diagram's states are the enum's, in the enum's order."""
    assert MACHINE["states"] == [one.value for one in CardState]


def test_every_declared_transition_has_an_example():
    """An arrow no log produces is a rule the fold does not hold."""
    assert {(before, after) for before, after, _, _ in EXAMPLES} == DECLARED


@pytest.mark.parametrize(
    "before, after, recallable, events",
    EXAMPLES,
    ids=[f"{before}-{after}-{n}" for n, (before, after, _, _) in enumerate(EXAMPLES)],
)
def test_an_example_s_last_event_makes_its_transition(before, after, recallable, events):
    """The fold reads the log without its last event as `before`, and the whole
    log as `after`."""
    found = states(recallable, events)
    assert (found[-2].value, found[-1].value) == (before, after)


gaps = st.integers(0, len(GAPS) - 1)
event = st.one_of(
    st.tuples(gaps, st.just("start")),
    st.tuples(gaps, st.just("attempt"), st.sampled_from(sorted(PROBLEMS)), st.booleans()),
    st.tuples(gaps, st.just("recall"), st.sampled_from(["t1", "t2"]), st.booleans(), st.booleans()),
    st.tuples(gaps, st.just("label"), st.integers(0, 30), st.sampled_from(list(FailureMode))),
    st.tuples(gaps, st.just("diagnosis"), st.integers(0, 30), st.sampled_from(list(Cause))),
    st.tuples(gaps, st.just("join")),
)


# a log starts from a state random events seldom reach, then continues freely
@settings(max_examples=400, deadline=None)
@given(
    st.integers(0, 2),
    st.sampled_from([[], LADDER, GRADUATED, LAPSED, FAILED_SITTING]),
    st.lists(event, max_size=14),
)
def test_no_log_changes_a_card_s_state_outside_the_machine(recallable, opening, events):
    """`api/card-states.md`: every change of state the fold makes is one of
    the machine's transitions."""
    found = [one.value for one in states(recallable, [*opening, *events])]
    changes = {(a, b) for a, b in zip(found, found[1:], strict=False) if a != b}
    assert changes <= DECLARED

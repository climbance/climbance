from datetime import UTC, datetime, timedelta

from climb.grouping import GAP, derived, grouped
from climb.schema import Attempt, Sitting, TestRunHead, Timer

T0 = datetime(2026, 10, 1, 9, tzinfo=UTC)
USER = "u-4f9c2a"


def attempt(id: str, minutes: float, **fields) -> Attempt:
    return Attempt(
        id=id,
        user_id=USER,
        problem_id=fields.pop("problem_id", "p1"),
        finished_at=T0 + timedelta(minutes=minutes),
        solved=fields.pop("solved", False),
        **fields,
    )


def ran(id: str, minutes: float, **fields) -> TestRunHead:
    return TestRunHead(
        id=id,
        created_at=T0 + timedelta(minutes=minutes),
        problem_id=fields.get("problem_id", "p1"),
        sitting_id=None,
        timer_id=fields.get("timer_id"),
    )


def ids(found: list[list[Attempt]]) -> list[list[str]]:
    return [[one.id for one in sitting] for sitting in found]


def test_acts_within_the_gap_are_one_sitting():
    assert ids(grouped([attempt("a1", 0), attempt("a2", 40)], [])) == [["a1", "a2"]]


def test_a_gap_past_the_bound_starts_a_new_sitting():
    assert ids(grouped([attempt("a1", 0), attempt("a2", 46)], [])) == [["a1"], ["a2"]]


def test_a_test_run_bridges_the_gap():
    """A test run is an act, so the work between two submissions holds."""
    found = grouped([attempt("a1", 0), attempt("a2", 80)], [ran("r1", 40)])

    assert ids(found) == [["a1", "a2"]]


def test_a_solve_does_not_end_the_sitting():
    """Work after a solve, such as a better form, is the same stretch."""
    found = grouped([attempt("a1", 0, solved=True), attempt("a2", 5)], [])

    assert ids(found) == [["a1", "a2"]]


def test_each_problem_chains_apart():
    found = grouped([attempt("a1", 0), attempt("b1", 5, problem_id="p2"), attempt("a2", 10)], [])

    assert ids(found) == [["a1", "a2"], ["b1"]]


def test_a_timer_s_acts_are_one_sitting_whatever_the_gap():
    """The user said when the timed stretch began and ended."""
    found = grouped([attempt("a1", 0, timer_id="t1"), attempt("a2", 120, timer_id="t1")], [])

    assert ids(found) == [["a1", "a2"]]


def test_a_timed_act_breaks_the_untimed_chain():
    found = grouped(
        [attempt("a1", 0), attempt("a2", 5, timer_id="t1"), attempt("a3", 10)],
        [],
    )

    assert ids(found) == [["a1"], ["a2"], ["a3"]]


def test_a_stored_sitting_groups_by_its_id():
    """A cold, an assisted or a legacy attempt keeps the sitting it was
    submitted in."""
    found = grouped(
        [attempt("a1", 0, sitting_id="s1"), attempt("a2", 5), attempt("a3", 200, sitting_id="s1")],
        [],
    )

    assert ids(found) == [["a1", "a3"], ["a2"]]


def test_a_sitting_is_over_past_the_gap_and_a_timer_s_when_stopped():
    timer = Timer(id="t1", user_id=USER, problem_id="p1", started_at=T0)
    (untimed,) = derived([attempt("a1", 0)], [])
    (timed,) = derived([attempt("a2", 0, timer_id="t1")], [], timers=[timer])

    assert not untimed.over(T0 + GAP) and untimed.over(T0 + GAP + timedelta(seconds=1))
    assert not timed.over(T0 + 10 * GAP)
    (stopped,) = derived(
        [attempt("a2", 0, timer_id="t1")],
        [],
        timers=[timer.model_copy(update={"stopped_at": T0 + timedelta(minutes=5)})],
    )
    assert stopped.over(T0 + timedelta(minutes=6))


def test_a_timer_or_stored_sitting_with_no_act_is_a_sitting_with_no_attempts():
    """The ladder reads one as a skip once it is over."""
    timer = Timer(id="t1", user_id=USER, problem_id="p1", started_at=T0, stopped_at=T0)
    stored = Sitting(id="s1", user_id=USER, problem_id="p2", started_at=T0, last_active_at=T0)

    found = derived([], [], timers=[timer], stored=[stored])

    assert [(one.key, one.attempts, one.timed, one.stored) for one in found] == [
        ("s1", [], False, True),
        ("t1", [], True, False),
    ]

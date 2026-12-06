from datetime import UTC, datetime, timedelta

from climb.grouping import GAP
from climb.schema import Attempt, TestRunHead
from climb.sitting import carry

T0 = datetime(2026, 10, 1, 9, tzinfo=UTC)
LATER = T0 + timedelta(days=1)


def attempt(id: str, *, minutes: int, solved: bool, code: str | None = "x = 1") -> Attempt:
    return Attempt(
        id=id,
        user_id="u-4f9c2a",
        problem_id="p1",
        finished_at=T0 + timedelta(minutes=minutes),
        solved=solved,
        code=code,
    )


def test_an_unsolved_last_attempt_is_carried():
    """Reopening a half-solved problem continues it."""
    one = carry(
        [attempt("a1", minutes=0, solved=False, code="wip")], [], run_started_at=None, now=LATER
    )

    assert (one.code, one.at) == ("wip", T0)


def test_a_solve_is_not_carried_into_a_new_sitting():
    """Prefilling an answer turns a re-solve into reading it."""
    one = carry(
        [attempt("a1", minutes=0, solved=False), attempt("a2", minutes=5, solved=True)],
        [],
        run_started_at=None,
        now=LATER,
    )

    assert one.code is None
    assert (one.solved_at, one.solving_open) == (T0 + timedelta(minutes=5), False)


def test_a_solve_is_carried_while_its_sitting_is_open():
    """A reload inside the gap keeps the solved code in the editor."""
    one = carry(
        [attempt("a1", minutes=0, solved=True, code="answer")],
        [],
        run_started_at=None,
        now=T0 + timedelta(minutes=10),
    )

    assert (one.code, one.solving_open, one.solved_closes_at) == ("answer", True, T0 + GAP)


def test_a_test_run_after_the_solve_keeps_its_sitting_open():
    """A test run is an act, so it extends the sitting as a submission does."""
    ran = TestRunHead(
        id="r1",
        created_at=T0 + timedelta(minutes=40),
        problem_id="p1",
        sitting_id=None,
        timer_id=None,
    )
    one = carry(
        [attempt("a1", minutes=0, solved=True, code="answer")],
        [ran],
        run_started_at=None,
        now=T0 + timedelta(minutes=60),
    )

    assert (one.code, one.solved_closes_at) == ("answer", ran.created_at + GAP)


def test_the_last_solve_s_code_is_offered_for_the_restore_press():
    """The page restores it only on the user's press."""
    one = carry(
        [attempt("a1", minutes=0, solved=True, code="answer")], [], run_started_at=None, now=LATER
    )

    assert (one.code, one.solved_code) == (None, "answer")


def test_work_after_a_solve_is_carried():
    """A wrong attempt after the solve is new work in progress."""
    one = carry(
        [attempt("a1", minutes=0, solved=True), attempt("a2", minutes=5, solved=False, code="new")],
        [],
        run_started_at=None,
        now=LATER,
    )

    assert one.code == "new"


def test_code_from_before_the_run_is_not_carried():
    """The run measures solving from its start."""
    started = T0 + timedelta(minutes=1)
    one = carry([attempt("a1", minutes=0, solved=False)], [], run_started_at=started, now=LATER)

    assert one.code is None and one.run_started_at == started


def test_code_from_within_the_run_is_carried():
    one = carry(
        [attempt("a1", minutes=5, solved=False, code="in")], [], run_started_at=T0, now=LATER
    )

    assert one.code == "in"


def test_nothing_attempted_carries_nothing():
    one = carry([], [], run_started_at=None, now=LATER)

    assert (one.code, one.solved_at) == (None, None)

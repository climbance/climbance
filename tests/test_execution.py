from datetime import UTC, datetime, timedelta

from helpers import make_problem

from climb.board.ability import practised
from climb.board.execution import score
from climb.schema import Attempt, FailureMode, ProblemStatus, RetirementReason, SelfLabel

T0 = datetime(2026, 9, 1, 10, tzinfo=UTC)
MINUTE = timedelta(minutes=1)
PROBLEMS = {
    "p1": make_problem("p1", techniques=["greedy"]),
    "bad": make_problem(
        "bad",
        techniques=["greedy"],
        status=ProblemStatus.RETIRED,
        retired_reason=RetirementReason.DEFECTIVE,
    ),
}


def submitted(sitting: str, n: int, *, solved: bool, problem: str = "p1") -> Attempt:
    return Attempt(
        id=f"{sitting}-{n}",
        user_id="u-4f9c2a",
        problem_id=problem,
        sitting_id=sitting,
        finished_at=T0 + n * MINUTE,
        solved=solved,
    )


def scores(attempts: list[Attempt], labels: dict[str, SelfLabel] | None = None) -> list[float]:
    """Each practice sitting's execution score, as the ability reads it."""
    found = practised(attempts, PROBLEMS, {}, labels or {}, set(), T0 + 60 * MINUTE)
    return [one.score for one in found]


def labelled(attempt: Attempt, mode: FailureMode) -> SelfLabel:
    return SelfLabel(
        id=f"l-{attempt.id}", attempt_id=attempt.id, created_at=attempt.finished_at, mode=mode
    )


def test_a_first_submission_solve_counts_more_than_a_later_one():
    """A failed submission showed a case, so the solve after it counts half."""
    first = [submitted("s", 0, solved=True)]
    later = [submitted("s", 0, solved=False), submitted("s", 1, solved=True)]
    assert (score(first, None), score(later, None)) == (1.0, 0.5)


def test_the_last_attempt_s_label_adjusts_the_sitting():
    """`syntax` counts less as a failure, and `gap` or `rust` count as one."""
    failed = [submitted("s", 0, solved=False)]
    solved = [submitted("s", 0, solved=True)]
    assert score(failed, FailureMode.SYNTAX) == 0.25
    assert score(solved, FailureMode.GAP) == 0.0
    assert score(failed, None) == 0.0


def test_a_sitting_counts_once_however_many_attempts_it_holds():
    """Counting attempts would punish a user who submits often."""
    many = [submitted("a", n, solved=n == 3) for n in range(4)]
    assert scores(many) == [0.5]


def test_a_defective_problem_s_sittings_count_for_nothing():
    """Its verdict decides something other than the form."""
    assert scores([submitted("a", 0, solved=True, problem="bad")]) == []


def test_the_label_is_read_from_the_attempt_that_first_solved():
    """A `gap` on the solving attempt zeroes the sitting, whatever follows."""
    sitting = [submitted("a", 0, solved=False), submitted("a", 1, solved=True)]
    later = submitted("a", 2, solved=True)
    labels = {sitting[1].id: labelled(sitting[1], FailureMode.GAP)}
    assert scores([*sitting, later], labels) == [0.0]


def test_an_attempt_after_the_first_solve_moves_nothing():
    """The better form submitted after a brute force solve, failed and labelled
    `gap`, leaves the sitting a first-submission solve."""
    solve, after = submitted("s", 0, solved=True), submitted("s", 1, solved=False)
    labels = {after.id: labelled(after, FailureMode.GAP)}
    assert scores([solve, after], labels) == [1.0]

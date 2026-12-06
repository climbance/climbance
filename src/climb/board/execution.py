"""One sitting's execution score: `api/mastery.md`."""

from collections.abc import Iterable, Sequence

from climb.grouping import grouped
from climb.schema import Attempt, FailureMode, TestRunHead

# the starting values `api/mastery.md` gives, each moved only on what the log
# measures
FIRST_SOLVE = 1.0
LATER_SOLVE = 0.5
SYNTAX_FAILURE = 0.25
MISSED = {FailureMode.GAP, FailureMode.RUST}


def score(attempts: Sequence[Attempt], label: FailureMode | None) -> float:
    """One sitting, over its attempts in the order they were submitted."""
    if label in MISSED:
        return 0.0
    if attempts[0].solved_unaided:
        return FIRST_SOLVE
    if any(one.solved_unaided for one in attempts):
        return LATER_SOLVE
    return SYNTAX_FAILURE if label is FailureMode.SYNTAX else 0.0


# unassisted alone: `api/sitting.md`, The derived sitting
def sittings(attempts: Iterable[Attempt], ran: Iterable[TestRunHead] = ()) -> list[list[Attempt]]:
    return grouped([one for one in attempts if one.assistance is None], ran)


def through_first_solve(sitting: Sequence[Attempt]) -> Sequence[Attempt]:
    """The attempts a sitting's verdict reads: `flows/drill-loop.md`."""
    solve = next((n for n, one in enumerate(sitting) if one.solved_unaided), None)
    return sitting if solve is None else sitting[: solve + 1]

import math
from collections.abc import Callable, Sequence
from typing import Any

import pytest
from helpers import a_call

from climb.generation import speedup
from climb.generation.agreement import CEILING
from climb.generation.speedup import MARGIN, Missing, search
from climb.runner import CaseRun, RunOutcome, weighs
from climb.schema import ExpectedSource, MachineProvenance

# what each solution answers and what one call costs, by the code the search
# is handed. The search reads its times from the runner, so a runner that
# reports given times rather than measured ones decides every test the same
# way on a loaded machine
SOLUTIONS: dict[str, tuple[Callable[..., Any], Callable[..., float]]] = {}


def solution(name: str, answer: Callable[..., Any], ms: Callable[..., float] = lambda *_: 0) -> str:
    SOLUTIONS[name] = (answer, ms)
    return name


def given_run(
    code: str,
    args: Sequence[Sequence[Any]],
    *,
    cap_ms: int,
    repeats: Sequence[int] | None = None,
    stop_early: bool = False,
) -> list[CaseRun]:
    answer, ms = SOLUTIONS[code]
    runs = []
    for one, count in zip(args, repeats or [1] * len(args), strict=True):
        try:
            value = answer(*one)
        except Exception as error:
            runs.append(CaseRun(RunOutcome.CRASHED, error=repr(error)))
            continue
        elapsed = ms(*one) * count
        if elapsed > cap_ms:
            runs.append(CaseRun(RunOutcome.TIMEOUT))
        else:
            runs.append(CaseRun(RunOutcome.RETURNED, value=value, elapsed_ms=round(elapsed)))
    return runs


@pytest.fixture(autouse=True)
def _given_times(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(speedup, "run", given_run)


# a naive solution whose cost grows with the square of the size, as a naive
# solution usually does: two calls take 20ms and three take 45ms, and the cap
# sits between them, so a bound of two finishes
SLEEPS = solution("square", lambda n: n, lambda n: n * n * 5)
FAST = solution("fast", lambda n: n)
FOREVER = solution("forever", lambda n: n, lambda n: math.inf)
LENGTH = solution("length", len)
CAP_MS = 37
MEASURE_MS = 2000


def searched(canonical: str = FAST, naive: str = SLEEPS, reference: str = FAST, **overrides):
    """The naive solution is what the walk times; the reference is what settles
    the case at the size it stops on."""
    return search(
        overrides.pop("make", lambda size: [size]),
        canonical=canonical,
        naive=naive,
        reference=reference,
        provenance=MachineProvenance.of(a_call()),
        cap_ms=overrides.pop("cap_ms", CAP_MS),
        largest=overrides.pop("largest", 16),
        measure_ms=overrides.pop("measure_ms", MEASURE_MS),
        ceiling=overrides.pop("ceiling", CEILING),
        **overrides,
    )


def test_the_size_it_settles_on_is_the_smallest_that_exceeds():
    """The halving is what makes it the smallest: the size below the one it
    returns was measured, and it fitted."""
    asked: list[int] = []

    def make(size: int) -> list[int]:
        asked.append(size)
        return [size]

    found = searched(make=make)

    assert found.found
    assert found.size - 1 in asked


def test_the_case_carries_the_arguments_at_that_size():
    """A size names no input on its own, so what is stored is what the
    generator built there."""
    found = searched()

    assert found.args == [found.size]


def test_the_case_names_the_call_that_wrote_the_input_generator():
    """The arguments are what that call's code built, so the search's own site
    is what the stored case compares under."""
    found = searched()

    assert found.case.provenance.call_id == "call-1"


def test_the_separating_case_was_won_by_no_round():
    """The search runs after the loop, so the case was never in the set the
    survivors were decided against."""
    assert searched().case.round is None


def test_both_measurements_are_carried():
    """A later search reads these rather than running the whole set again."""
    found = searched()

    assert found.naive_ms >= CAP_MS
    assert found.canonical_ms < CAP_MS


def test_a_naive_solution_that_finishes_everywhere_separates_nothing():
    """A defect where the template claimed a speedup, and nothing at all where
    it did not."""
    found = searched(largest=2)

    assert not found.found
    assert found.missing is Missing.NAIVE_FINISHED


def test_the_largest_legal_size_is_tried_before_the_search_gives_up():
    """Doubling from one reaches two and then four, so a bound of three is
    reached by clamping alone. A naive solution that fits everywhere is what
    makes the sizes it was asked for readable."""
    asked: list[int] = []

    def make(size: int) -> list[int]:
        asked.append(size)
        return [size]

    searched(naive=FAST, largest=3, make=make)

    assert asked == [1, 2, 3]


def test_a_canonical_that_crashes_at_that_size_failed():
    """A crash at scale says the canonical is wrong, not slow."""
    found = searched(canonical=solution("crashes-at-size", lambda n: [][n] if n > 2 else n))

    assert found.missing is Missing.CANONICAL_FAILED


def test_a_canonical_over_the_cap_is_too_slow_and_carries_its_time():
    """It is timed under the measuring cap, so it is too slow by a factor the
    record shows rather than a failure."""
    found = searched(canonical=SLEEPS)

    assert found.missing is Missing.CANONICAL_TOO_SLOW
    assert found.canonical_ms > CAP_MS


# 8ms at any size: over a tenth of the cap, and inside it
TENTH_SLOW = solution("tenth", lambda n: n, lambda n: 8)


def test_a_canonical_over_a_tenth_of_the_cap_separates_nothing():
    """A case the canonical only just answers fails a correct submission a few
    percent slower, so the margin is what makes it a test of the form."""
    found = searched(canonical=TENTH_SLOW)

    assert found.missing is Missing.CANONICAL_TOO_SLOW
    assert found.canonical_ms * MARGIN > CAP_MS


def test_a_naive_solution_that_crashes_is_neither():
    """A recursion limit at size says nothing about how long the naive
    solution takes."""
    found = searched(naive=solution("raises", lambda n: [][n]))

    assert found.missing is Missing.NAIVE_CRASHED


def test_a_naive_solution_beyond_the_measuring_cap_carries_no_time():
    """It exceeded the cap being separated, and by how much was never
    measured."""
    found = searched(naive=FOREVER, measure_ms=200)

    assert found.found
    assert found.size == 1
    assert found.naive_ms is None


def test_the_measuring_cap_sits_above_the_cap_being_separated():
    """Measured at the cap itself, every separating run is a timeout and no
    time is read from it."""
    with pytest.raises(ValueError, match="measuring cap"):
        searched(measure_ms=CAP_MS)


def test_the_search_starts_within_the_constraints():
    with pytest.raises(ValueError, match="smallest size"):
        searched(smallest=20, largest=16)


def test_an_input_over_the_ceiling_is_not_a_case():
    """A stored case is read whole on every verification, so what it may weigh
    is bounded rather than left to the separating size. The count step then
    finds nothing either, since a solution that returns a length has no time
    the cap can be divided by."""
    found = search(
        lambda size: [list(range(size))],
        canonical=LENGTH,
        naive=LENGTH,
        reference=LENGTH,
        provenance=MachineProvenance.of(a_call()),
        cap_ms=CAP_MS,
        largest=10_000,
        measure_ms=MEASURE_MS,
        ceiling=64,
    )

    assert found.missing is Missing.COUNT_TOO_LARGE


def test_the_walk_tries_the_largest_storable_input_before_giving_up():
    """Doubling leaves a factor of two under the ceiling untried, and a
    quadratic naive solution separates in that gap. Three fits and four does
    not, and the naive solution exceeds the cap at three."""
    # the case weighs its answer beside its arguments
    ceiling = weighs([list(range(3))]) + weighs(3)
    listed = solution("listed", len, lambda xs: len(xs) ** 2 * 5)

    found = searched(
        make=lambda size: [list(range(size))],
        canonical=LENGTH,
        naive=listed,
        reference=LENGTH,
        ceiling=ceiling,
    )

    assert found.found
    assert found.size <= 3


def unstorable():
    """A search that reaches a separating size and cannot store the case: the
    arguments fit and the answer does not, which the case carries together."""
    big = solution("big", lambda n: list(range(10000)))
    return searched(
        canonical=big,
        naive=solution("big-slow", lambda n: list(range(10000)), lambda n: n * 10),
        reference=big,
        ceiling=200,
    )


def test_a_returned_value_over_the_ceiling_is_not_a_case():
    assert unstorable().missing is Missing.CASE_TOO_LARGE


def test_an_answer_over_the_settling_ceiling_is_too_large_and_no_error():
    """`settle` drops a case over its own ceiling, which a search ceiling set
    higher does not reach: revision 3 raised on the empty set."""
    huge = solution("huge", lambda n: "x" * (CEILING + 1))
    found = searched(
        canonical=huge,
        naive=solution("huge-slow", lambda n: "x" * (CEILING + 1), lambda n: n * 10),
        reference=huge,
        ceiling=CEILING * 2,
    )

    assert found.missing is Missing.CASE_TOO_LARGE


def test_a_case_over_the_ceiling_is_told_from_a_walk_that_never_reached_one():
    """One proves the speedup and loses the case, the other looked nowhere. A
    run reading them as one answer cannot tell a defect from an unknown."""
    assert unstorable().missing is not Missing.INPUT_TOO_LARGE


def test_a_separation_it_proved_carries_the_size_and_both_times():
    """The speedup holds at that size, and the measurements are what say so.
    Without them the run reports nothing it paid to establish."""
    found = unstorable()

    assert found.size is not None
    assert found.naive_ms >= CAP_MS
    assert found.canonical_ms < CAP_MS


def test_a_naive_solution_that_finishes_is_told_from_an_input_that_does_not_fit():
    """One is a defect where a speedup was claimed, the other a problem whose
    separating input is out of reach."""
    assert searched(largest=2).missing is Missing.NAIVE_FINISHED


def test_the_case_carries_the_reference_s_answer_and_not_the_naive_solution_s():
    """Two solutions, two jobs: the naive one is timed and the reference is
    what says what the case returns."""
    found = searched(naive=solution("negated", lambda n: -n, lambda n: n * 1000))

    assert found.case.expected == found.size
    assert found.case.expected_from is ExpectedSource.REFERENCE


def test_the_expected_value_is_the_reference_s_where_it_computed_one():
    """The settle rule the first case set uses. A case the canonical produced
    passes by construction, and this one is a test of it."""
    found = searched()

    assert found.case.expected == found.size
    assert found.case.expected_from is ExpectedSource.REFERENCE


def test_the_expected_value_is_the_canonical_s_beyond_the_reference_s_reach():
    """Nothing else can compute it, and the case is then evidence about the
    cap rather than about the verdict."""
    found = searched(reference=FOREVER, measure_ms=200)

    assert found.case.expected_from is ExpectedSource.CANONICAL


def test_two_solutions_disagreeing_at_that_size_is_not_a_case():
    """A canonical correct on the small cases and wrong at scale is what the
    separating input catches."""
    found = searched(canonical=solution("off-by-one", lambda n: n + 1))

    assert found.missing is Missing.DISAGREED
    assert found.disagreement.canonical == found.disagreement.reference + 1


# one call is 3ms against a cap of 37, so the ceiling stops the size walk long
# before the naive solution is slow enough and only a count separates the two
SLOW_ONCE = solution("slow-once", len, lambda xs: 3)
COUNTS = LENGTH


def counted(**overrides):
    """A walk the ceiling ends with the naive solution under the cap, which is
    what a sublinear form leaves. A list of `size` zeros weighs three bytes an
    element, so forty stops the walk on an input a case can still carry."""
    return searched(
        canonical=overrides.pop("canonical", COUNTS),
        naive=overrides.pop("naive", SLOW_ONCE),
        reference=overrides.pop("reference", COUNTS),
        make=overrides.pop("make", lambda size: [[0] * size]),
        largest=overrides.pop("largest", 64),
        ceiling=overrides.pop("ceiling", 40),
        **overrides,
    )


def test_a_walk_the_ceiling_ended_separates_by_the_count():
    """A form whose one application is sublinear separates on no input the
    ceiling holds, and repeating the call reaches the cap on the one it does."""
    found = counted()

    assert found.found
    assert found.repeats > 1
    assert found.naive_ms > CAP_MS


def test_the_case_carries_the_count_the_search_settled_on():
    """The case separates under its own terms, so a verification that ran it
    once would pass the solution the search timed out."""
    found = counted()

    assert found.case.repeats == found.repeats


def test_a_count_no_ceiling_bounds_still_stops():
    """The cap divided by a time of nothing is unbounded, and a search that
    walked it would spend the run."""
    found = counted(naive=COUNTS)

    assert found.missing is Missing.COUNT_TOO_LARGE


def test_a_size_the_statement_bounds_is_not_repeated():
    """A walk that reached the statement's own bound is a defect in the run,
    which `content-repo/cards.md` names, rather than a size the ceiling hid."""
    found = counted(largest=2, ceiling=CEILING)

    assert found.missing is Missing.NAIVE_FINISHED


def test_a_repeated_canonical_over_the_cap_is_too_slow_with_its_count():
    """Repeated as the naive solution is, two solutions within a constant
    factor both exceed the cap, and that is the margin's meaning."""
    found = counted(canonical=solution("as-slow", len, lambda xs: 3))

    assert found.missing is Missing.CANONICAL_TOO_SLOW
    assert found.repeats > 1
    assert found.canonical_ms > CAP_MS


def test_a_repeated_canonical_beyond_the_measuring_cap_is_too_slow():
    """No time is read past the measuring cap, and the count is still the one
    that ran."""
    found = counted(canonical=solution("never-repeated", len, lambda xs: math.inf))

    assert found.missing is Missing.CANONICAL_TOO_SLOW
    assert found.repeats > 1
    assert found.canonical_ms is None

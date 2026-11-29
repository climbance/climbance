from helpers import PROVENANCE

from climb.mint import case
from climb.runner.execution import CaseRun, RunOutcome
from climb.runner.verdicts import result
from climb.schema import RETURNED_KEPT, CaseOutcome, CaseRule

EXPECTS_TWO = case("p1", [1], 2, provenance=PROVENANCE)


def test_a_wrong_case_keeps_what_it_returned():
    """A reopened sitting shows the failing case's return without a rerun."""
    ran = CaseRun(RunOutcome.RETURNED, value={"b": None, "a": 3}, elapsed_ms=1)

    kept = result(EXPECTS_TWO, ran)

    assert (kept.outcome, kept.returned) == (CaseOutcome.WRONG, '{"a": 3, "b": null}')


def test_a_passing_case_keeps_no_return():
    passed = result(EXPECTS_TWO, CaseRun(RunOutcome.RETURNED, value=2, elapsed_ms=1))

    assert passed.returned is None


def test_a_return_past_the_bound_is_not_kept():
    """The log would otherwise grow by a case's weight per wrong submission."""
    big = "x" * RETURNED_KEPT

    wrong = result(EXPECTS_TWO, CaseRun(RunOutcome.RETURNED, value=big, elapsed_ms=1))

    assert (wrong.outcome, wrong.returned) == (CaseOutcome.WRONG, None)


TENTH = case("p1", [1], 0.1, absolute_tolerance=1e-9, provenance=PROVENANCE)


def returned(value) -> CaseRun:
    return CaseRun(RunOutcome.RETURNED, value=value, elapsed_ms=1)


def test_a_case_without_a_tolerance_compares_a_float_bit_for_bit():
    """Two correct orders of summation differ in the last bit and fail."""
    exact = case("p1", [1], 0.30000000000000004, provenance=PROVENANCE)

    assert result(exact, returned(0.3)).outcome is CaseOutcome.WRONG


def test_a_tolerance_passes_a_float_within_its_bound():
    assert result(TENTH, returned(0.1 + 1e-12)).outcome is CaseOutcome.PASSED


def test_a_tolerance_fails_a_float_past_its_bound():
    assert result(TENTH, returned(0.1001)).outcome is CaseOutcome.WRONG


def test_a_tolerance_reaches_into_lists_and_objects():
    nested = case("p1", [1], [0.5, {"x": 2.0}], relative_tolerance=1e-9, provenance=PROVENANCE)

    assert result(nested, returned([0.5 + 1e-15, {"x": 2}])).outcome is CaseOutcome.PASSED
    assert result(nested, returned([0.5, {"y": 2.0}])).outcome is CaseOutcome.WRONG
    assert result(nested, returned([0.5])).outcome is CaseOutcome.WRONG


def test_a_tolerance_keeps_a_bool_apart_from_a_number():
    """`True` and `1` stay two answers, as under JSON equality."""
    one = case("p1", [1], 1, absolute_tolerance=0.5, provenance=PROVENANCE)

    assert result(one, returned(True)).outcome is CaseOutcome.WRONG


def test_a_tolerance_never_passes_nan():
    assert result(TENTH, returned(float("nan"))).outcome is CaseOutcome.WRONG


def test_a_compared_case_names_the_rule_that_decided_it():
    """A verdict stays readable after the rule a later case uses moves."""
    assert result(EXPECTS_TWO, returned(3)).rule is CaseRule.EQUAL
    assert result(TENTH, returned(0.1)).rule is CaseRule.CLOSE


def test_a_case_that_returned_nothing_names_no_rule():
    crashed = CaseRun(RunOutcome.CRASHED, value=None, elapsed_ms=None, error="boom")

    assert result(EXPECTS_TWO, crashed).rule is None

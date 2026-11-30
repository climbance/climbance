"""What a run decided, case by case. Comparison sits here, never in the
backend."""

from collections.abc import Sequence

from climb.runner.encoding import agrees, as_json, deciding_rule
from climb.runner.execution import CaseRun, RunOutcome, run, run_async
from climb.schema import RETURNED_KEPT, CaseOutcome, CaseResult, Json, TestCase, Tolerance

DECIDED = {RunOutcome.TIMEOUT: CaseOutcome.TIMEOUT, RunOutcome.CRASHED: CaseOutcome.CRASHED}


def verify(
    code: str,
    cases: Sequence[TestCase],
    *,
    cap_ms: int,
    stop_early: bool = False,
) -> list[CaseResult]:
    return [one for one, _ in judge(code, cases, cap_ms=cap_ms, stop_early=stop_early)]


def judge(
    code: str,
    cases: Sequence[TestCase],
    *,
    cap_ms: int,
    stop_early: bool = False,
) -> list[tuple[CaseResult, CaseRun]]:
    """Each case's result beside the run it was decided from, which holds the
    returned value a result does not store."""
    # `run` rather than `outputs`: a `CaseResult` carries the elapsed time,
    # and `stop_early` is why the zip is not strict
    ran = run(
        code,
        [case.args for case in cases],
        cap_ms=cap_ms,
        repeats=[case.repeats for case in cases],
        stop_early=stop_early,
    )
    return [(result(case, one), one) for case, one in zip(cases, ran, strict=False)]


async def judge_async(
    code: str, cases: Sequence[TestCase], *, cap_ms: int
) -> list[tuple[CaseResult, CaseRun]]:
    """`judge`, awaiting the run: `api/README.md`, Routes that wait."""
    repeats = [case.repeats for case in cases]
    ran = await run_async(code, [case.args for case in cases], cap_ms=cap_ms, repeats=repeats)
    return [(result(case, one), one) for case, one in zip(cases, ran, strict=False)]


def result(case: TestCase, ran: CaseRun) -> CaseResult:
    outcome = decide(ran, case.expected, case.tolerance)
    returned = as_json(ran.value) if outcome is CaseOutcome.WRONG else None
    return CaseResult(
        case_id=case.id,
        outcome=outcome,
        elapsed_ms=ran.elapsed_ms,
        error=ran.error,
        returned=returned
        if returned is not None and len(returned.encode()) <= RETURNED_KEPT
        else None,
        rule=deciding_rule(case.tolerance) if ran.returned else None,
    )


def decide(ran: CaseRun, expected: Json, tolerance: Tolerance | None = None) -> CaseOutcome:
    # apart from `result` because generation decides the canonical before any
    # case has an id
    if not ran.returned:
        return DECIDED[ran.outcome]
    return CaseOutcome.PASSED if agrees(ran.value, expected, tolerance) else CaseOutcome.WRONG

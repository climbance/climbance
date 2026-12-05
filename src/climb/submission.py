"""A submission: the sitting's checks and the caps, the run, and the attempt it
mints, `api/submission.md`. The async form awaits the broker holding no thread
and no connection: `api/README.md`, Routes that wait."""

import json
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict
from starlette.concurrency import run_in_threadpool

from climb import mint
from climb.cases import CaseLog
from climb.log import AttemptLog, RunFaultLog, SampleRunLog, SittingStore
from climb.runner import CaseRun, judge, judge_async, runner
from climb.schema import (
    CaseOutcome,
    CaseResult,
    Execution,
    RunKind,
    SampleRun,
    Sitting,
    TestCase,
)
from climb.sitting import DRILL_CAP_MS, Admitted, Failure, Submitted, admit


def submit(
    sittings: SittingStore,
    cases: CaseLog,
    log: AttemptLog,
    sitting_id: str,
    code: str,
    *,
    user_id: str,
    restored: bool = False,
    cold: bool = False,
    now: datetime | None = None,
) -> Submitted:
    ready = admit(sittings, cases, log, sitting_id, user_id=user_id, cold=cold, now=now)
    runs = RunFaultLog(log.root).counted(
        user_id,
        RunKind.SUBMISSION,
        ready.at,
        lambda: judge(code, ready.cases, cap_ms=DRILL_CAP_MS),
    )
    return record(log, ready, code, runs, restored=restored)


async def submit_async(
    sittings: SittingStore,
    cases: CaseLog,
    log: AttemptLog,
    sitting_id: str,
    code: str,
    *,
    user_id: str,
    restored: bool = False,
    cold: bool = False,
) -> Submitted:
    ready = await run_in_threadpool(
        admit, sittings, cases, log, sitting_id, user_id=user_id, cold=cold
    )
    runs = await RunFaultLog(log.root).counted_async(
        user_id, RunKind.SUBMISSION, ready.at, judge_async(code, ready.cases, cap_ms=DRILL_CAP_MS)
    )
    return await run_in_threadpool(record, log, ready, code, runs, restored=restored)


# how many of a problem's first cases a sample run executes: `api/submission.md`
SAMPLES = 3


class Sample(BaseModel):
    """One sample as a sample run shows it: the case whole, and what the code
    did on it."""

    model_config = ConfigDict(frozen=True)

    case_id: str
    outcome: CaseOutcome
    args: list[Any]
    expected: Any
    returned: Any  # on a passed or a wrong case alone
    error: str | None  # on a crash alone
    elapsed_ms: int | None


class Sampled(BaseModel):
    model_config = ConfigDict(frozen=True)

    run: SampleRun
    samples: list[Sample]


async def run_samples_async(
    sittings: SittingStore,
    cases: CaseLog,
    log: AttemptLog,
    sitting_id: str,
    code: str,
    *,
    user_id: str,
) -> Sampled:
    """The code on the problem's samples, under the submission's checks and
    caps, recorded as a sample run rather than an attempt."""
    ready = await run_in_threadpool(admit, sittings, cases, log, sitting_id, user_id=user_id)
    samples = ready.cases[:SAMPLES]
    runs = await RunFaultLog(log.root).counted_async(
        user_id, RunKind.SAMPLE, ready.at, judge_async(code, samples, cap_ms=DRILL_CAP_MS)
    )
    judged = Execution(cap_ms=DRILL_CAP_MS, runner=runner(), results=[result for result, _ in runs])
    record = mint.sample_run(ready.sitting, code, judged, ready.at)
    await run_in_threadpool(SampleRunLog(log.root).append, record)
    return Sampled(
        run=record,
        samples=[
            Sample(
                case_id=case.id,
                outcome=result.outcome,
                args=case.args,
                expected=case.expected,
                returned=ran.value if ran.returned else None,
                error=result.error,
                elapsed_ms=result.elapsed_ms,
            )
            for case, (result, ran) in zip(samples, runs, strict=True)
        ],
    )


def record(
    log: AttemptLog,
    admitted: Admitted,
    code: str,
    runs: list[tuple[CaseResult, CaseRun]],
    *,
    restored: bool = False,
) -> Submitted:
    """The attempt and its verification, from the run's results."""
    one, at = admitted.sitting, admitted.at
    judged = Execution(cap_ms=DRILL_CAP_MS, runner=runner(), results=[result for result, _ in runs])
    attempt = mint.attempt(one, code, solved=judged.verified, finished_at=at, restored=restored)
    verification = mint.attempt_verification(attempt.id, judged)
    log.append_attempt(attempt)
    log.append_verification(verification)
    # a solve leaves the sitting running for a better form: `api/sitting.md`
    return Submitted(
        attempt=attempt,
        sitting=one,
        verification=verification,
        failure=_first_failure(admitted.cases, runs),
    )


def last_submitted(log: AttemptLog, cases: CaseLog, sitting: Sitting) -> Submitted | None:
    """The sitting's last submission as the page showed it when it was made."""
    mine = log.attempts(sitting.user_id, sitting_id=sitting.id)
    if not mine:
        return None
    attempt = max(mine, key=lambda one: one.finished_at)
    runs = log.verifications(sitting.user_id, attempt_id=attempt.id)
    if not runs:
        return None
    return Submitted(
        attempt=attempt,
        sitting=sitting,
        verification=runs[-1],
        failure=_kept_failure(cases.for_problem(sitting.problem_id), runs[-1].results),
    )


def _kept_failure(cases: list[TestCase], results: list[CaseResult]) -> Failure | None:
    by_id = {one.id: one for one in cases}
    for result in results:
        if result.outcome is CaseOutcome.PASSED:
            continue
        case = by_id[result.case_id]
        kept = result.returned is not None
        return Failure(
            case_id=case.id,
            outcome=result.outcome,
            args=case.args,
            expected=case.expected,
            returned=json.loads(result.returned) if result.returned is not None else None,
            returned_kept=kept or result.outcome is not CaseOutcome.WRONG,
            error=result.error,
        )
    return None


def _first_failure(cases: list[TestCase], runs: list[tuple[CaseResult, CaseRun]]) -> Failure | None:
    for one, (result, ran) in zip(cases, runs, strict=True):
        if result.outcome is not CaseOutcome.PASSED:
            return Failure(
                case_id=one.id,
                outcome=result.outcome,
                args=one.args,
                expected=one.expected,
                returned=ran.value if ran.returned else None,
                error=result.error,
            )
    return None

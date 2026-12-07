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
from climb.log import AttemptLog, RunFaultLog, SittingStore, TestRunLog, TimerStore
from climb.problems import ProblemStore
from climb.runner import (
    CaseRun,
    as_json,
    decide,
    deciding_rule,
    judge,
    judge_async,
    run_async,
    runner,
)
from climb.schema import (
    RETURNED_KEPT,
    CaseOutcome,
    CaseResult,
    Execution,
    ReferenceOutcome,
    RunKind,
    Sitting,
    SolutionRole,
    TestCase,
    TestRun,
    TestRunCase,
    Timer,
    Tolerance,
    Untimed,
)
from climb.sitting import (
    DRILL_CAP_MS,
    Failure,
    Missing,
    Refused,
    Submitted,
    admit,
    test_runs_capped,
)
from climb.solutions import SolutionLog
from climb.storage import Database
from climb.timer import Practice, practised, stop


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
    return record(log, ready.sitting, ready.cases, ready.at, code, runs, restored=restored)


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
    return await run_in_threadpool(
        record, log, ready.sitting, ready.cases, ready.at, code, runs, restored=restored
    )


async def practice_async(
    problems: ProblemStore,
    timers: TimerStore,
    cases: CaseLog,
    log: AttemptLog,
    problem_id: str,
    code: str,
    *,
    user_id: str,
    restored: bool = False,
) -> Submitted:
    """A submission to the problem, on its running timer or untimed."""
    ready = await run_in_threadpool(
        practised, problems, timers, cases, log, problem_id, user_id=user_id
    )
    runs = await RunFaultLog(log.root).counted_async(
        user_id, RunKind.SUBMISSION, ready.at, judge_async(code, ready.cases, cap_ms=DRILL_CAP_MS)
    )
    submitted = await run_in_threadpool(
        record, log, ready.held, ready.cases, ready.at, code, runs, restored=restored
    )
    if not (submitted.attempt.solved and isinstance(ready.held, Timer)):
        return submitted
    # a solve stops its timer at the submission, so the clock reads the time
    # to solve: `api/sitting.md`
    try:
        timed = await run_in_threadpool(stop, timers, ready.held.id, user_id=user_id, now=ready.at)
    except Refused:  # stopped in another tab while the code ran: that stop stands
        stood = await run_in_threadpool(timers.get, ready.held.id)
        return submitted.model_copy(update={"timer": stood})
    return submitted.model_copy(update={"timer": timed.timer})


# the samples a test run starts from, the most cases it takes, and the most a
# case's arguments weigh as JSON: `api/submission.md`
SAMPLES = 3
TEST_RUN_CASES = 8
OWN_ARGS_BYTES = 16 * 1024


def samples(cases: CaseLog, problem_id: str) -> list[list[Any]]:
    """Each sample's arguments, which the page's own cases start from."""
    return cases.first_args(problem_id, SAMPLES)


class Tried(BaseModel):
    """One case of a test run as the page shows it: the case whole, and what
    the code did on it. The reference's error is stored and never served: its
    message quotes the reference's own lines."""

    model_config = ConfigDict(frozen=True)

    case_id: str | None  # the sample's, where its arguments ran unedited
    args: list[Any]
    expected: Any
    reference: ReferenceOutcome | None
    outcome: CaseOutcome | None  # none where the reference gave nothing to compare
    returned: Any  # where the code returned alone
    error: str | None
    elapsed_ms: int | None


class Tested(BaseModel):
    model_config = ConfigDict(frozen=True)

    run: TestRun
    cases: list[Tried]


async def test_run_async(
    problems: ProblemStore,
    timers: TimerStore,
    cases: CaseLog,
    log: AttemptLog,
    problem_id: str,
    code: str,
    chosen: list[list[Any]],
    *,
    user_id: str,
    stored: tuple[SittingStore, str] | None = None,
) -> Tested:
    """The code on the cases the user chose, under the test run caps,
    recorded as a test run rather than an attempt. `stored` names a stored
    sitting the run belongs to, an assisted one."""
    ready = await run_in_threadpool(
        _ready, problems, timers, cases, log, problem_id, user_id, stored
    )
    samples = {as_json(one.args): one for one in ready.cases[:SAMPLES]}
    matched = [samples.get(as_json(args)) for args in chosen]
    own = [args for args, sample in zip(chosen, matched, strict=True) if sample is None]
    reference = await run_in_threadpool(_reference, log.root, problem_id) if own else None
    # an own case is decided under the samples' tolerance: `api/submission.md`
    tolerance = next(iter(samples.values())).tolerance if samples else None

    async def both() -> tuple[list[CaseRun], list[CaseRun]]:
        expected = (
            await run_async(reference, own, cap_ms=DRILL_CAP_MS) if reference is not None else []
        )
        repeats = [sample.repeats if sample else 1 for sample in matched]
        ran = await run_async(code, chosen, cap_ms=DRILL_CAP_MS, repeats=repeats)
        return expected, ran

    answers, ran = await RunFaultLog(log.root).counted_async(
        user_id, RunKind.TEST_RUN, ready.at, both()
    )
    references = iter(answers)
    decided = [
        _tried(args, sample, None if sample else next(references, None), one, tolerance)
        for args, sample, one in zip(chosen, matched, ran, strict=True)
    ]
    record = mint.test_run(
        ready.held,
        code,
        [kept for kept, _ in decided],
        ready.at,
        cap_ms=DRILL_CAP_MS,
        runner=runner(),
    )
    await run_in_threadpool(TestRunLog(log.root).append, record)
    return Tested(run=record, cases=[shown for _, shown in decided])


def _ready(
    problems: ProblemStore,
    timers: TimerStore,
    cases: CaseLog,
    log: AttemptLog,
    problem_id: str,
    user_id: str,
    stored: tuple[SittingStore, str] | None,
) -> Practice:
    if stored is None:
        return practised(
            problems, timers, cases, log, problem_id, user_id=user_id, caps=test_runs_capped
        )
    sittings, sitting_id = stored
    one = admit(sittings, cases, log, sitting_id, user_id=user_id, caps=test_runs_capped)
    if one.sitting.problem_id != problem_id:
        raise Missing(f"no sitting {sitting_id} on {problem_id}")
    return Practice(held=one.sitting, cases=one.cases, at=one.at)


def _reference(root: Database, problem_id: str) -> str | None:
    found = SolutionLog(root).for_problem(problem_id, SolutionRole.REFERENCE)
    return found[0].code if found else None


def _tried(
    args: list[Any],
    sample: TestCase | None,
    reference: CaseRun | None,
    ran: CaseRun,
    tolerance: Tolerance | None,
) -> tuple[TestRunCase, Tried]:
    if sample is not None:
        expected, tolerance, answered = sample.expected, sample.tolerance, None
    elif reference is not None and reference.returned:
        expected, answered = reference.value, ReferenceOutcome.RETURNED
    else:
        # no reference solution stored reads as one that crashed
        expected = None
        answered = ReferenceOutcome(reference.outcome) if reference else ReferenceOutcome.CRASHED
    known = answered in (None, ReferenceOutcome.RETURNED)
    outcome = decide(ran, expected, tolerance) if known or not ran.returned else None
    returned = as_json(ran.value) if ran.returned and outcome is not CaseOutcome.PASSED else None
    kept = TestRunCase(
        case_id=sample.id if sample else None,
        args=args,
        expected=expected,
        reference=answered,
        reference_error=reference.error
        if reference and answered is ReferenceOutcome.CRASHED
        else None,
        outcome=outcome,
        elapsed_ms=ran.elapsed_ms,
        error=ran.error,
        returned=returned
        if returned is not None and len(returned.encode()) <= RETURNED_KEPT
        else None,
        rule=deciding_rule(tolerance) if ran.returned and known else None,
    )
    shown = Tried(
        case_id=kept.case_id,
        args=args,
        expected=expected,
        reference=answered,
        outcome=outcome,
        returned=ran.value if ran.returned else None,
        error=ran.error,
        elapsed_ms=ran.elapsed_ms,
    )
    return kept, shown


def record(
    log: AttemptLog,
    held: Sitting | Timer | Untimed,
    cases: list[TestCase],
    at: datetime,
    code: str,
    runs: list[tuple[CaseResult, CaseRun]],
    *,
    restored: bool = False,
) -> Submitted:
    """The attempt and its verification, from the run's results."""
    judged = Execution(cap_ms=DRILL_CAP_MS, runner=runner(), results=[result for result, _ in runs])
    attempt = mint.attempt(held, code, solved=judged.verified, finished_at=at, restored=restored)
    verification = mint.attempt_verification(attempt.id, judged)
    log.append_attempt(attempt)
    log.append_verification(verification)
    # a solve ends no sitting, so a better form can follow: `api/sitting.md`
    return Submitted(
        attempt=attempt,
        sitting=held if isinstance(held, Sitting) else None,
        timer=held if isinstance(held, Timer) else None,
        verification=verification,
        failure=_first_failure(cases, runs),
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
        failure=kept_failure(cases.for_problem(sitting.problem_id), runs[-1].results),
    )


def kept_failure(cases: list[TestCase], results: list[CaseResult]) -> Failure | None:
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

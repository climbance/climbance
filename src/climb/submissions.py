"""A user's submissions on a problem, read back as a list and one at a time:
`api/submission.md`, Reading submissions back."""

from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict

from climb.cases import CaseLog
from climb.grouping import derived
from climb.log import AttemptLog, SittingStore
from climb.schema import (
    Attempt,
    AttemptVerification,
    CaseOutcome,
    ClaimSource,
    FailureMode,
    TestRunHead,
)
from climb.schema.sitting import Assistance
from climb.sitting import Failure, Missing, modes, owned_attempt
from climb.submission import kept_failure


class SubmissionRow(BaseModel):
    """One submission as the list shows it."""

    model_config = ConfigDict(frozen=True)

    attempt_id: str
    finished_at: datetime
    solved: bool
    passed: int
    cases: int
    # the first failing case's outcome; none on a solve
    outcome: CaseOutcome | None
    time_to_solve_sec: float | None
    cold: bool
    timed: bool
    current: bool  # its sitting is not over: `api/sitting.md`
    assistance: Assistance | None
    reviewed: bool  # the user claimed the techniques it used


class SubmissionRead(BaseModel):
    """One submission whole: the code, the run, and its first failing case."""

    model_config = ConfigDict(frozen=True)

    attempt: Attempt
    verification: AttemptVerification | None
    failure: Failure | None
    cold: bool
    current: bool
    reviewed: bool
    # what its review asks: the problem's techniques, and the modes its
    # verdict leaves open
    techniques: list[str] = []
    modes: list[FailureMode] = []


def submissions(
    log: AttemptLog,
    sittings: SittingStore,
    ran: list[TestRunHead],
    problem_id: str,
    *,
    user_id: str,
    now: datetime | None = None,
) -> list[SubmissionRow]:
    """The user's attempts on the problem, newest first, in every sitting.
    `ran` is the user's test runs, which the sittings are derived with."""
    cold, hidden = _cold(sittings, user_id)
    mine = [
        one for one in log.attempts(user_id, problem_id=problem_id) if one.sitting_id not in hidden
    ]
    current = _current(mine, ran, problem_id, now)
    verified = log.verifications(user_id, attempt_ids=[one.id for one in mine])
    runs = {one.attempt_id: one for one in verified}
    reviewed = _reviewed(log, user_id)
    rows: list[SubmissionRow] = []
    for one in sorted(mine, key=lambda attempt: attempt.finished_at, reverse=True):
        results = runs[one.id].results if one.id in runs else []
        failing = next((r.outcome for r in results if r.outcome is not CaseOutcome.PASSED), None)
        rows.append(
            SubmissionRow(
                attempt_id=one.id,
                finished_at=one.finished_at,
                solved=one.solved,
                passed=sum(r.outcome is CaseOutcome.PASSED for r in results),
                cases=len(results),
                outcome=failing,
                time_to_solve_sec=one.time_to_solve_sec,
                cold=one.sitting_id in cold,
                timed=one.timer_id is not None,
                current=one.id in current,
                assistance=one.assistance,
                reviewed=one.id in reviewed,
            )
        )
    return rows


def submission(
    log: AttemptLog,
    cases: CaseLog,
    sittings: SittingStore,
    ran: list[TestRunHead],
    attempt_id: str,
    *,
    user_id: str,
    now: datetime | None = None,
) -> SubmissionRead:
    attempt = owned_attempt(log, attempt_id, user_id=user_id)
    cold, hidden = _cold(sittings, user_id)
    if attempt.sitting_id in hidden:
        raise Missing(f"no attempt {attempt_id}")
    runs = log.verifications(user_id, attempt_id=attempt_id)
    run = runs[-1] if runs else None
    mine = log.attempts(user_id, problem_id=attempt.problem_id)
    return SubmissionRead(
        attempt=attempt,
        verification=run,
        failure=kept_failure(cases.for_problem(attempt.problem_id), run.results) if run else None,
        cold=attempt.sitting_id in cold,
        current=attempt_id in _current(mine, ran, attempt.problem_id, now),
        reviewed=attempt_id in _reviewed(log, user_id),
        modes=modes(attempt, run),
    )


def _current(
    attempts: list[Attempt], ran: list[TestRunHead], problem_id: str, now: datetime | None
) -> set[str]:
    """The attempts of the problem's sitting that is not over."""
    at = now or datetime.now(UTC)
    mine = [one for one in ran if one.problem_id == problem_id]
    return {each.id for one in derived(attempts, mine) if not one.over(at) for each in one.attempts}


def _cold(sittings: SittingStore, user_id: str) -> tuple[set[str | None], set[str | None]]:
    """The user's cold sittings, and those still running. A running cold
    sitting shows its failing case by number alone: `api/rating.md`."""
    cold = [one for one in sittings.all(user_id) if one.cold]
    return {one.id for one in cold}, {one.id for one in cold if one.ended_at is None}


def _reviewed(log: AttemptLog, user_id: str) -> set[str]:
    return {one.attempt_id for one in log.claims(user_id) if one.source is ClaimSource.USER}

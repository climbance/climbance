"""A user's submissions on a problem, read back: `api/submission.md`."""

from fastapi import APIRouter

from climb.api.context import Root, UserId
from climb.api.writes import techniques_of
from climb.cases import CaseLog
from climb.log import AttemptLog, SittingStore, TestRunLog
from climb.submissions import SubmissionRead, SubmissionRow, submission, submissions

router = APIRouter()


@router.get("/problems/{problem_id}/submissions")
def listed(root: Root, user_id: UserId, problem_id: str) -> list[SubmissionRow]:
    ran = TestRunLog(root).heads(user_id)
    return submissions(AttemptLog(root), SittingStore(root), ran, problem_id, user_id=user_id)


@router.get("/attempts/{attempt_id}")
def read(root: Root, user_id: UserId, attempt_id: str) -> SubmissionRead:
    ran = TestRunLog(root).heads(user_id)
    read = submission(
        AttemptLog(root), CaseLog(root), SittingStore(root), ran, attempt_id, user_id=user_id
    )
    return read.model_copy(update={"techniques": techniques_of(root, read.attempt.problem_id)})

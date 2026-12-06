"""One user's whole log, read out and erased as one, and the account deleted
with it: `concepts/log-records.md` gives what each holds, and why no other
user's record is touched."""

from typing import Any

from pydantic import BaseModel
from sqlalchemy import Connection, Table, delete, or_, select, text

from climb.calls.table import calls
from climb.knowledge.table import (
    answers,
    certification_exams,
    focuses,
    lesson_marks,
    limit_raises,
    module_orders,
    module_status_changes,
    setting_changes,
    stints,
)
from climb.log.ai_sittings import AISittingStore
from climb.log.ai_table import (
    ai_attempt_ablations,
    ai_attempt_case_results,
    ai_attempt_gradings,
    ai_attempts,
    ai_decisions,
    ai_sittings,
    model_recordings,
)
from climb.log.assistant import events_for, suggestions_for, turns
from climb.log.assistant.table import (
    assistant_suggestions,
    assistant_turns,
    assisted_runs,
    suggestion_events,
)
from climb.log.feedback import FeedbackLog
from climb.log.fills import FillLog
from climb.log.judgements import JudgementLog
from climb.log.model_recordings import ModelRecordingLog
from climb.log.predictions import PredictionLog
from climb.log.recall_practices import RecallPracticeLog
from climb.log.recall_table import (
    recall_attempt_case_results,
    recall_attempts,
    recall_practice_case_results,
    recall_practices,
)
from climb.log.recalls import RecallLog
from climb.log.retirement_requests import RetirementRequestLog
from climb.log.run_faults import RunFaultLog
from climb.log.runs import CardRunLog
from climb.log.sittings import SittingStore
from climb.log.store import AttemptLog
from climb.log.table import (
    app_codes,
    app_tokens,
    attempt_claims,
    attempt_verification_case_results,
    attempt_verifications,
    attempts,
    card_run_probes,
    card_runs,
    diagnoses,
    feedback,
    fills,
    identities,
    judgements,
    predictions,
    retirement_requests,
    run_faults,
    self_labels,
    sessions,
    sitting_pauses,
    sittings,
    test_run_cases,
    test_runs,
    timer_pauses,
    timers,
    users,
)
from climb.log.test_runs import TestRunLog
from climb.log.timers import TimerStore
from climb.schema import (
    AIAttempt,
    AIAttemptGrading,
    AIDecision,
    AISitting,
    Answer,
    Attempt,
    AttemptClaim,
    AttemptVerification,
    Call,
    CardRun,
    CertificationExam,
    Diagnosis,
    Feedback,
    Fill,
    Focus,
    Judgement,
    LessonMark,
    LimitRaise,
    ModelRecording,
    ModuleOrder,
    ModuleStatusChange,
    Prediction,
    RecallAttempt,
    RecallPractice,
    RetirementRequest,
    RunFault,
    SelfLabel,
    SettingChange,
    Sitting,
    Stint,
    TestRun,
    Timer,
)
from climb.schema.assistant import AssistantTurn, Suggestion, SuggestionEvent
from climb.storage import Database

# each knowledge table, by the field `UserLog` holds its records in
KNOWLEDGE: dict[str, Table] = {
    "answers": answers,
    "stints": stints,
    "module_status_changes": module_status_changes,
    "focuses": focuses,
    "lesson_marks": lesson_marks,
    "certification_exams": certification_exams,
    "limit_raises": limit_raises,
    "module_orders": module_orders,
    "setting_changes": setting_changes,
}


class UserLog(BaseModel):
    """Every record of one user's log, and the calls a model made about the
    user's code or for the user's request."""

    user_id: str
    sittings: list[Sitting]
    # timed practice: `api/sitting.md`, The timer
    timers: list[Timer] = []
    assistant_turns: list[AssistantTurn] = []
    assistant_suggestions: list[Suggestion] = []
    suggestion_events: list[SuggestionEvent] = []
    attempts: list[Attempt]
    verifications: list[AttemptVerification]
    claims: list[AttemptClaim]
    self_labels: list[SelfLabel]
    diagnoses: list[Diagnosis]
    judgements: list[Judgement]
    fills: list[Fill]
    predictions: list[Prediction]
    card_runs: list[CardRun]
    recall_attempts: list[RecallAttempt]
    retirement_requests: list[RetirementRequest]
    feedback: list[Feedback]
    run_faults: list[RunFault]
    # the runs a sitting's code made before submitting: `api/submission.md`
    test_runs: list[TestRun] = []
    # the forms run again after a graded recall: `api/recall.md`
    recall_practices: list[RecallPractice] = []
    # the AI sittings: `api/ai-sitting.md`
    ai_sittings: list[AISitting] = []
    ai_attempts: list[AIAttempt] = []
    ai_attempt_gradings: list[AIAttemptGrading] = []
    ai_decisions: list[AIDecision] = []
    # each AI attempt's hosted generation calls: `sandbox/README.md`
    model_recordings: list[ModelRecording] = []
    calls: list[Call]
    # the knowledge log: `api/knowledge-log.md`
    answers: list[Answer]
    stints: list[Stint]
    module_status_changes: list[ModuleStatusChange]
    focuses: list[Focus]
    lesson_marks: list[LessonMark]
    certification_exams: list[CertificationExam]
    limit_raises: list[LimitRaise]
    module_orders: list[ModuleOrder]
    setting_changes: list[SettingChange]


def whole_log(root: Database, user_id: str) -> UserLog:
    log = AttemptLog(root)
    ai = AISittingStore(root)
    held = SittingStore(root).all(user_id)
    ai_held = ai.sittings(user_id)
    exchanges = turns(
        root, *(one.id for one in held), ai_sitting_ids=tuple(one.id for one in ai_held)
    )
    suggestions = suggestions_for(root, *(one.call_id for one in exchanges))
    claims = log.claims(user_id)
    diagnosed = log.diagnoses(user_id)
    recorded = [r for a in ai.attempts(user_id) for r in ModelRecordingLog(root).for_attempt(a.id)]
    named = {one.call_id for one in [*claims, *diagnosed, *recorded] if one.call_id is not None}
    named.update(one.call_id for one in exchanges)
    with root.connect() as conn:
        named |= set(conn.execute(select(calls.c.id).where(calls.c.user_id == user_id)).scalars())
        rows = conn.execute(
            select(calls).where(calls.c.id.in_(named)).order_by(calls.c.appended)
        ).mappings()
        called = [Call.model_validate(dict(row)) for row in rows]
    return UserLog.model_validate(
        {
            "user_id": user_id,
            "sittings": held,
            "timers": TimerStore(root).all(user_id),
            "assistant_turns": exchanges,
            "assistant_suggestions": suggestions,
            "suggestion_events": events_for(root, *(one.id for one in suggestions)),
            "attempts": log.attempts(user_id),
            "verifications": log.verifications(user_id),
            "claims": claims,
            "self_labels": log.self_labels(user_id),
            "diagnoses": diagnosed,
            "judgements": JudgementLog(root).for_user(user_id),
            "fills": FillLog(root).for_user(user_id),
            "predictions": PredictionLog(root).for_user(user_id),
            "card_runs": CardRunLog(root).all(user_id),
            "recall_attempts": RecallLog(root).all(user_id),
            "recall_practices": RecallPracticeLog(root).all(user_id),
            "retirement_requests": RetirementRequestLog(root).for_user(user_id),
            "feedback": FeedbackLog(root).for_user(user_id),
            "run_faults": RunFaultLog(root).for_user(user_id),
            "test_runs": TestRunLog(root).for_user(user_id),
            "ai_sittings": ai_held,
            "ai_attempts": ai.attempts(user_id),
            "ai_attempt_gradings": ai.gradings(user_id),
            "ai_decisions": ai.decisions(user_id),
            "model_recordings": recorded,
            "calls": called,
            # rows, each validated into the record its field names
            **{name: _knowledge(root, table, user_id) for name, table in KNOWLEDGE.items()},
        }
    )


def _knowledge(root: Database, table: Table, user_id: str) -> list[dict[str, Any]]:
    query = select(table).where(table.c.user_id == user_id).order_by(table.c.appended)
    with root.connect() as conn:
        return [dict(row) for row in conn.execute(query).mappings()]


def erased(root: Database, user_id: str) -> dict[str, int]:
    with root.begin() as conn:
        return _erase(conn, user_id)


def account_deleted(root: Database, user_id: str) -> dict[str, int]:
    """Erases the user's log, sign-ins and account in one transaction."""
    with root.begin() as conn:
        counted = _erase(conn, user_id)
        for table, where in (
            (app_codes, app_codes.c.user_id == user_id),
            (app_tokens, app_tokens.c.user_id == user_id),
            (sessions, sessions.c.user_id == user_id),
            (identities, identities.c.user_id == user_id),
            (users, users.c.id == user_id),
        ):
            counted[table.name] = conn.execute(delete(table).where(where)).rowcount
    return counted


def _erase(conn: Connection, user_id: str) -> dict[str, int]:
    """Deletes the user's whole log, and each call a model made about the
    user's code or for the user's request that no other record names. Returns
    how many rows left each table."""
    theirs = select(attempts.c.id).where(attempts.c.user_id == user_id)
    runs = select(attempt_verifications.c.id).where(attempt_verifications.c.attempt_id.in_(theirs))
    held = select(sittings.c.id).where(sittings.c.user_id == user_id)
    ai_held = select(ai_sittings.c.id).where(ai_sittings.c.user_id == user_id)
    turn_owner = or_(
        assistant_turns.c.sitting_id.in_(held), assistant_turns.c.ai_sitting_id.in_(ai_held)
    )
    exchanges = select(assistant_turns.c.call_id).where(turn_owner)
    suggestions = select(assistant_suggestions.c.id).where(
        assistant_suggestions.c.call_id.in_(exchanges)
    )
    started = select(card_runs.c.id).where(card_runs.c.user_id == user_id)
    tested = select(test_runs.c.id).where(test_runs.c.user_id == user_id)
    timed = select(timers.c.id).where(timers.c.user_id == user_id)
    recalled = select(recall_attempts.c.id).where(recall_attempts.c.user_id == user_id)
    practised = select(recall_practices.c.id).where(recall_practices.c.user_id == user_id)
    submitted = select(ai_attempts.c.id).where(ai_attempts.c.user_id == user_id)
    graded = select(ai_attempt_gradings.c.id).where(
        ai_attempt_gradings.c.ai_attempt_id.in_(submitted)
    )
    counted: dict[str, int] = {}
    # the one delete the append-only tables let through, and for this
    # transaction alone
    conn.execute(text("SET LOCAL climb.erasing = 'on'"))
    named = (
        set(
            conn.execute(
                select(attempt_claims.c.call_id).where(
                    attempt_claims.c.attempt_id.in_(theirs), attempt_claims.c.call_id.is_not(None)
                )
            ).scalars()
        )
        | set(
            conn.execute(
                select(diagnoses.c.call_id).where(diagnoses.c.attempt_id.in_(theirs))
            ).scalars()
        )
        | set(conn.execute(select(calls.c.id).where(calls.c.user_id == user_id)).scalars())
        | set(
            conn.execute(
                select(model_recordings.c.call_id).where(
                    model_recordings.c.ai_attempt_id.in_(submitted)
                )
            ).scalars()
        )
    )
    named.update(conn.execute(exchanges).scalars())
    # children before the rows they name, since the foreign keys refuse the
    # other order
    for table, where in (
        (
            attempt_verification_case_results,
            attempt_verification_case_results.c.attempt_verification_id.in_(runs),
        ),
        (attempt_verifications, attempt_verifications.c.attempt_id.in_(theirs)),
        (attempt_claims, attempt_claims.c.attempt_id.in_(theirs)),
        (self_labels, self_labels.c.attempt_id.in_(theirs)),
        (diagnoses, diagnoses.c.attempt_id.in_(theirs)),
        (attempts, attempts.c.user_id == user_id),
        (suggestion_events, suggestion_events.c.suggestion_id.in_(suggestions)),
        (assistant_suggestions, assistant_suggestions.c.call_id.in_(exchanges)),
        (assistant_turns, turn_owner),
        (assisted_runs, assisted_runs.c.sitting_id.in_(held)),
        (test_run_cases, test_run_cases.c.test_run_id.in_(tested)),
        (test_runs, test_runs.c.user_id == user_id),
        (sitting_pauses, sitting_pauses.c.sitting_id.in_(held)),
        (sittings, sittings.c.user_id == user_id),
        (timer_pauses, timer_pauses.c.timer_id.in_(timed)),
        (timers, timers.c.user_id == user_id),
        (
            recall_attempt_case_results,
            recall_attempt_case_results.c.recall_attempt_id.in_(recalled),
        ),
        (recall_attempts, recall_attempts.c.user_id == user_id),
        (
            recall_practice_case_results,
            recall_practice_case_results.c.recall_practice_id.in_(practised),
        ),
        (recall_practices, recall_practices.c.user_id == user_id),
        (judgements, judgements.c.user_id == user_id),
        (fills, fills.c.user_id == user_id),
        (predictions, predictions.c.user_id == user_id),
        (retirement_requests, retirement_requests.c.user_id == user_id),
        (feedback, feedback.c.user_id == user_id),
        (run_faults, run_faults.c.user_id == user_id),
        (card_run_probes, card_run_probes.c.card_run_id.in_(started)),
        (card_runs, card_runs.c.user_id == user_id),
        (
            ai_attempt_case_results,
            ai_attempt_case_results.c.ai_attempt_grading_id.in_(graded),
        ),
        (ai_attempt_ablations, ai_attempt_ablations.c.ai_attempt_grading_id.in_(graded)),
        (ai_attempt_gradings, ai_attempt_gradings.c.ai_attempt_id.in_(submitted)),
        (ai_decisions, ai_decisions.c.user_id == user_id),
        (model_recordings, model_recordings.c.ai_attempt_id.in_(submitted)),
        (ai_attempts, ai_attempts.c.user_id == user_id),
        (ai_sittings, ai_sittings.c.user_id == user_id),
        *((table, table.c.user_id == user_id) for table in KNOWLEDGE.values()),
    ):
        counted[table.name] = conn.execute(delete(table).where(where)).rowcount
    counted["calls"] = _unnamed_calls(conn, named)
    return counted


def _unnamed_calls(conn: Connection, named: set[str]) -> int:
    # every column the database knows to reference a call, read from its
    # catalog, so a table added later keeps its calls without an edit here
    referencing = conn.execute(
        text(
            "SELECT conrelid::regclass::text, attname FROM pg_constraint"
            " JOIN pg_attribute ON attrelid = conrelid AND attnum = ANY(conkey)"
            " WHERE contype = 'f' AND confrelid = 'calls'::regclass"
        )
    ).all()
    still = " AND ".join(
        f'NOT EXISTS (SELECT 1 FROM "{table}" WHERE "{column}" = calls.id)'
        for table, column in referencing
    )
    return conn.execute(
        text(f"DELETE FROM calls WHERE id = ANY(:named) AND {still}"), {"named": sorted(named)}
    ).rowcount

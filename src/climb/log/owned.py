"""One user's whole log, read out and erased as one, and the account deleted
with it: `concepts/log-records.md` gives what each holds, and why no other
user's record is touched."""

from typing import Any

from pydantic import BaseModel
from sqlalchemy import Connection, Table, delete, select, text

from climb.calls.table import calls
from climb.knowledge.table import (
    answers,
    focuses,
    lesson_marks,
    limit_raises,
    module_orders,
    module_status_changes,
    setting_changes,
    stints,
)
from climb.lab.checks import CheckStore
from climb.lab.current import LabStore
from climb.lab.store import LabHistory
from climb.lab.table import (
    lab_check_cases,
    lab_checks,
    lab_connections,
    lab_deliveries,
    lab_inputs,
    lab_model_calls,
    lab_operations,
    lab_parts,
    lab_requests,
    lab_revision_connections,
    lab_revision_parts,
    lab_revision_workers,
    lab_revisions,
    lab_values,
    lab_worker_revision_inputs,
    lab_worker_revisions,
    lab_workers,
    labs,
)
from climb.log.assistant import events_for, suggestions_for, turns
from climb.log.assistant.table import (
    assistant_requests,
    assistant_suggestions,
    assistant_turns,
    assisted_runs,
    suggestion_events,
)
from climb.log.feedback import FeedbackLog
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
    attempt_claims,
    attempt_verification_case_results,
    attempt_verifications,
    attempts,
    card_run_probes,
    card_runs,
    feedback,
    identities,
    predictions,
    retirement_requests,
    run_admissions,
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
from climb.log.users import lock_user
from climb.schema import (
    Answer,
    Attempt,
    AttemptClaim,
    AttemptVerification,
    Call,
    CardRun,
    Feedback,
    Focus,
    LessonMark,
    LimitRaise,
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
from climb.schema.assistant import AssistantTurn, AssistedRun, Suggestion, SuggestionEvent
from climb.schema.lab import Lab, LabCheck, LabRequest, LabRevision, LabWorkerRevision
from climb.storage import Database

# each knowledge table, by the field `UserLog` holds its records in
KNOWLEDGE: dict[str, Table] = {
    "answers": answers,
    "stints": stints,
    "module_status_changes": module_status_changes,
    "focuses": focuses,
    "lesson_marks": lesson_marks,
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
    assisted_runs: list[AssistedRun] = []
    assistant_suggestions: list[Suggestion] = []
    suggestion_events: list[SuggestionEvent] = []
    attempts: list[Attempt]
    verifications: list[AttemptVerification]
    claims: list[AttemptClaim]
    self_labels: list[SelfLabel]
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
    calls: list[Call]
    # the knowledge log: `api/knowledge-log.md`
    answers: list[Answer]
    stints: list[Stint]
    module_status_changes: list[ModuleStatusChange]
    focuses: list[Focus]
    lesson_marks: list[LessonMark]
    limit_raises: list[LimitRaise]
    module_orders: list[ModuleOrder]
    setting_changes: list[SettingChange]
    # the labs as they are, and their history: `api/lab.md`
    labs: list[Lab] = []
    lab_worker_revisions: list[LabWorkerRevision] = []
    lab_revisions: list[LabRevision] = []
    lab_requests: list[LabRequest] = []
    lab_checks: list[LabCheck] = []


def whole_log(root: Database, user_id: str) -> UserLog:
    with root.transaction(), root.begin() as conn:
        conn.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        return _export(root, user_id)


def _export(root: Database, user_id: str) -> UserLog:
    log = AttemptLog(root)
    held = SittingStore(root).all(user_id)
    exchanges = turns(root, *(one.id for one in held))
    suggestions = suggestions_for(root, *(one.call_id for one in exchanges))
    claims = log.claims(user_id)
    named = {one.call_id for one in claims if one.call_id is not None}
    named.update(one.call_id for one in exchanges)
    with root.connect() as conn:
        named |= set(conn.execute(select(calls.c.id).where(calls.c.user_id == user_id)).scalars())
        run_times = (
            conn.execute(
                select(assisted_runs.c.sitting_id, assisted_runs.c.created_at)
                .join(sittings)
                .where(sittings.c.user_id == user_id)
                .order_by(assisted_runs.c.appended)
            )
            .mappings()
            .all()
        )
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
            "assisted_runs": run_times,
            "assistant_suggestions": suggestions,
            "suggestion_events": events_for(root, *(one.id for one in suggestions)),
            "attempts": log.attempts(user_id),
            "verifications": log.verifications(user_id),
            "claims": claims,
            "self_labels": log.self_labels(user_id),
            "predictions": PredictionLog(root).for_user(user_id),
            "card_runs": CardRunLog(root).all(user_id),
            "recall_attempts": RecallLog(root).all(user_id),
            "recall_practices": RecallPracticeLog(root).all(user_id),
            "retirement_requests": RetirementRequestLog(root).for_user(user_id),
            "feedback": FeedbackLog(root).for_user(user_id),
            "run_faults": RunFaultLog(root).for_user(user_id),
            "test_runs": TestRunLog(root).for_user(user_id),
            "calls": called,
            "labs": LabStore(root).all(user_id),
            "lab_worker_revisions": LabHistory(root).worker_revisions(user_id),
            "lab_revisions": LabHistory(root).revisions(user_id),
            "lab_requests": LabHistory(root).requests(user_id),
            "lab_checks": CheckStore(root).of(user_id),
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
    lock_user(conn, user_id)
    conn.execute(delete(run_admissions).where(run_admissions.c.user_id == user_id))
    conn.execute(delete(assistant_requests).where(assistant_requests.c.user_id == user_id))
    theirs = select(attempts.c.id).where(attempts.c.user_id == user_id)
    runs = select(attempt_verifications.c.id).where(attempt_verifications.c.attempt_id.in_(theirs))
    held = select(sittings.c.id).where(sittings.c.user_id == user_id)
    turn_owner = assistant_turns.c.sitting_id.in_(held)
    exchanges = select(assistant_turns.c.call_id).where(turn_owner)
    suggestions = select(assistant_suggestions.c.id).where(
        assistant_suggestions.c.call_id.in_(exchanges)
    )
    started = select(card_runs.c.id).where(card_runs.c.user_id == user_id)
    tested = select(test_runs.c.id).where(test_runs.c.user_id == user_id)
    timed = select(timers.c.id).where(timers.c.user_id == user_id)
    recalled = select(recall_attempts.c.id).where(recall_attempts.c.user_id == user_id)
    practised = select(recall_practices.c.id).where(recall_practices.c.user_id == user_id)
    owned = select(labs.c.id).where(labs.c.user_id == user_id)
    built = select(lab_revisions.c.id).where(lab_revisions.c.lab_id.in_(owned))
    asked = select(lab_requests.c.id).where(lab_requests.c.lab_id.in_(owned))
    tried = select(lab_checks.c.id).where(lab_checks.c.lab_id.in_(owned))
    sent = select(lab_values.c.id).where(lab_values.c.request_id.in_(asked))
    # a running request writes under this lock, so none adds a row meanwhile
    conn.execute(owned.with_for_update())
    worked = select(lab_operations.c.id).where(lab_operations.c.request_id.in_(asked))
    counted: dict[str, int] = {}
    # the one delete the append-only tables let through, and for this
    # transaction alone
    conn.execute(text("SET LOCAL climb.erasing = 'on'"))
    named = set(
        conn.execute(
            select(attempt_claims.c.call_id).where(
                attempt_claims.c.attempt_id.in_(theirs), attempt_claims.c.call_id.is_not(None)
            )
        ).scalars()
    ) | set(conn.execute(select(calls.c.id).where(calls.c.user_id == user_id)).scalars())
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
        (predictions, predictions.c.user_id == user_id),
        (retirement_requests, retirement_requests.c.user_id == user_id),
        (feedback, feedback.c.user_id == user_id),
        (run_faults, run_faults.c.user_id == user_id),
        (card_run_probes, card_run_probes.c.card_run_id.in_(started)),
        (card_runs, card_runs.c.user_id == user_id),
        (lab_check_cases, lab_check_cases.c.check_id.in_(tried)),
        (lab_checks, lab_checks.c.lab_id.in_(owned)),
        (lab_deliveries, lab_deliveries.c.value_id.in_(sent)),
        (lab_values, lab_values.c.request_id.in_(asked)),
        (lab_model_calls, lab_model_calls.c.operation_id.in_(worked)),
        (lab_operations, lab_operations.c.request_id.in_(asked)),
        (lab_requests, lab_requests.c.lab_id.in_(owned)),
        (lab_revision_connections, lab_revision_connections.c.revision_id.in_(built)),
        (lab_revision_workers, lab_revision_workers.c.revision_id.in_(built)),
        (lab_revision_parts, lab_revision_parts.c.revision_id.in_(built)),
        (lab_revisions, lab_revisions.c.lab_id.in_(owned)),
        (lab_connections, lab_connections.c.lab_id.in_(owned)),
        (lab_inputs, lab_inputs.c.lab_id.in_(owned)),
        (lab_workers, lab_workers.c.lab_id.in_(owned)),
        (lab_worker_revision_inputs, lab_worker_revision_inputs.c.lab_id.in_(owned)),
        (lab_worker_revisions, lab_worker_revisions.c.lab_id.in_(owned)),
        (lab_parts, lab_parts.c.lab_id.in_(owned)),
        (labs, labs.c.user_id == user_id),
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

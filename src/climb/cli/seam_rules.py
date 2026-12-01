"""The seam rules, each the rows breaking one hand-off between two features:
`database/seams.md`."""

from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import text

from climb.cards import CardStore
from climb.diagnosing import measured_causes
from climb.judging import digest
from climb.log import AttemptLog, idle_users
from climb.problems import ProblemStore
from climb.storage import Database
from climb.techniques import codes

GRACE = timedelta(days=7)

type Found = list[tuple[Any, ...]]


@dataclass(frozen=True)
class Seam:
    id: str
    rows: Callable[[Database, datetime], Found]


def _sql(query: str) -> Callable[[Database, datetime], Found]:
    statement = text(query)

    def rows(root: Database, now: datetime) -> Found:
        bound = {
            "now": now,
            "grace": now - GRACE,
            "day": now - timedelta(days=1),
            "hour": now - timedelta(hours=1),
            "codes": sorted(codes()),
        }
        used = {key: value for key, value in bound.items() if f":{key}" in query}
        with root.connect() as conn:
            return [tuple(row) for row in conn.execute(statement, used)]

    return rows


# each standing record: the user's over the machine's, then the latest
_LABEL = """
    SELECT DISTINCT ON (attempt_id) attempt_id, mode FROM self_labels
    ORDER BY attempt_id, created_at DESC, appended DESC
"""
_MATCH = """
    SELECT DISTINCT ON (template_id, solution_id) template_id, solution_id, matched
    FROM template_matches
    ORDER BY template_id, solution_id, (source = 'user') DESC, created_at DESC, appended DESC
"""
_LIVE_SUBTOPIC = """
    SELECT s.id, s.techniques, m.slug AS module FROM subtopics s
    JOIN topics t ON t.id = s.topic_id JOIN modules m ON m.id = t.module_id
    WHERE s.retired_at IS NULL AND t.retired_at IS NULL AND m.retired_at IS NULL
"""

SITTING = [
    Seam(
        "attempt-off-sitting",
        _sql("""
            SELECT a.id, a.sitting_id FROM attempts a JOIN sittings s ON s.id = a.sitting_id
            WHERE s.user_id <> a.user_id OR s.problem_id <> a.problem_id
        """),
    ),
    Seam(
        "attempt-after-end",
        _sql("""
            SELECT a.id, a.sitting_id FROM attempts a JOIN sittings s ON s.id = a.sitting_id
            WHERE a.finished_at > s.ended_at
        """),
    ),
    Seam(
        "attempt-unverified",
        _sql("""
            SELECT a.id FROM attempts a WHERE a.code IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM attempt_verifications v WHERE v.attempt_id = a.id)
        """),
    ),
    Seam(
        "solved-against-cases",
        _sql("""
            WITH latest AS (
                SELECT DISTINCT ON (attempt_id) id, attempt_id FROM attempt_verifications
                ORDER BY attempt_id, created_at DESC, appended DESC
            ), counted AS (
                SELECT l.attempt_id, count(r.*) AS cases,
                    count(r.*) FILTER (WHERE r.outcome <> 'passed') AS failed
                FROM latest l LEFT JOIN attempt_verification_case_results r
                    ON r.attempt_verification_id = l.id
                GROUP BY l.attempt_id
            )
            SELECT a.id, a.solved FROM attempts a JOIN counted c ON c.attempt_id = a.id
            WHERE (a.solved AND c.failed > 0) OR (NOT a.solved AND c.cases > 0 AND c.failed = 0)
        """),
    ),
    Seam(
        "label-against-verdict",
        _sql(f"""
            SELECT a.id, l.mode FROM ({_LABEL}) l JOIN attempts a ON a.id = l.attempt_id
            WHERE (a.solved AND l.mode IN ('gap', 'rust', 'syntax'))
            OR (NOT a.solved AND l.mode IN ('speed', 'none'))
        """),
    ),
    Seam(
        "claim-outside-vocabulary",
        _sql("""
            SELECT c.id, t.code FROM attempt_claims c, unnest(c.techniques) AS t(code)
            WHERE NOT t.code = ANY(:codes)
        """),
    ),
    Seam(
        "cold-on-seen-problem",
        _sql("""
            SELECT s.id, s.problem_id FROM sittings s WHERE s.cold AND (
                EXISTS (SELECT 1 FROM sittings o WHERE o.user_id = s.user_id
                    AND o.problem_id = s.problem_id AND o.started_at < s.started_at)
                OR EXISTS (SELECT 1 FROM attempts a WHERE a.user_id = s.user_id
                    AND a.problem_id = s.problem_id AND a.finished_at < s.started_at)
            )
        """),
    ),
    Seam(
        "cold-paused",
        _sql("""
            SELECT DISTINCT s.id FROM sittings s JOIN sitting_pauses p ON p.sitting_id = s.id
            WHERE s.cold
        """),
    ),
    Seam(
        "unclaimed-attempt",
        _sql("""
            SELECT a.id FROM attempts a WHERE a.code IS NOT NULL AND a.finished_at < :grace
            AND NOT EXISTS (SELECT 1 FROM attempt_claims c WHERE c.attempt_id = a.id)
        """),
    ),
]


def _unmeasured(root: Database, now: datetime) -> Found:
    """Each unlabelled failed attempt whose diagnoses the pick reads none of,
    read as the pick reads them: `climb.api.picks`."""
    with root.connect() as conn:
        found = conn.execute(
            text(f"""
                SELECT DISTINCT a.user_id, a.id FROM attempts a
                JOIN diagnoses d ON d.attempt_id = a.id
                WHERE NOT a.solved AND NOT EXISTS (
                    SELECT 1 FROM ({_LABEL}) l WHERE l.attempt_id = a.id)
            """)
        ).all()
    if not found:
        return []
    named: defaultdict[str, set[str]] = defaultdict(set)
    for user_id, attempt_id in found:
        named[user_id].add(attempt_id)
    log = AttemptLog(root)
    templates = {one.id: one for card in CardStore(root).all() for one in card.templates}
    unread: Found = []
    for user_id, ids in sorted(named.items()):
        attempts = [one for one in log.attempts(user_id) if one.id in ids]
        problems = {
            one.id: one for one in ProblemStore(root).named({a.problem_id for a in attempts})
        }
        causes = measured_causes(problems, templates, attempts, log.diagnosed(ids))
        unread += [(one,) for one in sorted(ids - causes.keys())]
    return unread


FAILURE = [
    Seam(
        "failure-undiagnosed",
        _sql("""
            SELECT a.id FROM attempts a
            WHERE NOT a.solved AND a.code IS NOT NULL AND a.finished_at < :grace
            AND NOT EXISTS (SELECT 1 FROM diagnoses d WHERE d.attempt_id = a.id)
        """),
    ),
    Seam("diagnosis-unmeasured", _unmeasured),
    Seam(
        "diagnosis-after-pick",
        _sql(f"""
            SELECT d.id, p.id FROM diagnoses d
            JOIN attempts a ON a.id = d.attempt_id
            JOIN problems pr ON pr.id = a.problem_id
            JOIN predictions p ON p.user_id = a.user_id
                AND p.template_id = pr.target_template_id
                AND p.created_at > a.finished_at AND p.created_at < d.created_at
            WHERE d.cause = 'slip' AND NOT a.solved
            AND NOT EXISTS (SELECT 1 FROM ({_LABEL}) l WHERE l.attempt_id = a.id)
            AND NOT EXISTS (SELECT 1 FROM diagnoses e
                WHERE e.attempt_id = a.id AND e.created_at <= p.created_at)
        """),
    ),
    Seam(
        "prediction-without-act",
        _sql("""
            SELECT p.id, p.act FROM predictions p WHERE p.created_at < :day AND NOT CASE p.act
                WHEN 'recall' THEN EXISTS (SELECT 1 FROM recall_attempts r
                    WHERE r.user_id = p.user_id AND r.template_id = p.template_id
                    AND r.created_at >= p.created_at)
                WHEN 'sitting' THEN EXISTS (SELECT 1 FROM sittings s
                    WHERE s.user_id = p.user_id AND s.problem_id = p.problem_id
                    AND s.started_at >= p.created_at)
                ELSE EXISTS (SELECT 1 FROM card_runs r
                    WHERE r.user_id = p.user_id AND r.card_id = p.card_id
                    AND r.started_at >= p.created_at)
            END
        """),
    ),
]


def _stale_items(root: Database, _now: datetime) -> Found:
    with root.connect() as conn:
        held = conn.execute(
            text("""
                SELECT 'judgement', i.id, i.form_digest, t.code FROM judgement_items i
                JOIN card_templates t ON t.id = i.template_id WHERE i.status = 'served'
                UNION ALL
                SELECT 'key-line', i.id, i.form_digest, t.code FROM key_line_items i
                JOIN card_templates t ON t.id = i.template_id WHERE i.status = 'served'
            """)
        ).all()
    return [(kind, id) for kind, id, form, code in held if form != digest(code)]


CARDS = [
    Seam(
        "card-without-subtopic",
        _sql(f"""
            SELECT c.slug FROM cards c WHERE NOT EXISTS (
                SELECT 1 FROM ({_LIVE_SUBTOPIC}) s
                WHERE s.module = c.module AND c.technique = ANY(s.techniques))
        """),
    ),
    Seam(
        "technique-without-questions",
        _sql(f"""
            SELECT c.slug FROM cards c WHERE NOT EXISTS (
                SELECT 1 FROM ({_LIVE_SUBTOPIC}) s JOIN questions q ON q.subtopic_id = s.id
                WHERE c.technique = ANY(s.techniques) AND q.retired_at IS NULL)
        """),
    ),
    Seam(
        "core-template-without-rung",
        _sql(f"""
            SELECT c.slug, t.slug FROM card_templates t JOIN cards c ON c.id = t.card_id
            WHERE t.kind = 'code' AND NOT t.optional AND NOT EXISTS (
                SELECT 1 FROM ({_MATCH}) m
                JOIN solutions so ON so.id = m.solution_id
                JOIN problems p ON p.id = so.problem_id
                WHERE m.template_id = t.id AND m.matched AND p.status = 'created')
        """),
    ),
    Seam(
        "probe-retired",
        _sql("""
            SELECT r.id, p.id FROM card_run_probes pr
            JOIN card_runs r ON r.id = pr.card_run_id JOIN problems p ON p.id = pr.problem_id
            WHERE p.status = 'retired'
        """),
    ),
    Seam("item-stale-form", _stale_items),
]

CORPUS = [
    Seam(
        "problem-incomplete",
        _sql("""
            SELECT p.id FROM problems p WHERE p.status = 'created' AND (
                NOT EXISTS (SELECT 1 FROM solutions s
                    WHERE s.problem_id = p.id AND s.role = 'reference')
                OR NOT EXISTS (SELECT 1 FROM test_cases c WHERE c.problem_id = p.id)
                OR NOT EXISTS (SELECT 1 FROM solutions s
                    JOIN verifications v ON v.solution_id = s.id
                    WHERE s.problem_id = p.id AND s.role = 'canonical')
            )
        """),
    ),
    Seam(
        "canonical-unmatched",
        _sql("""
            SELECT p.id, s.id FROM problems p JOIN solutions s ON s.problem_id = p.id
            WHERE p.status = 'created' AND s.role = 'canonical'
            AND NOT EXISTS (SELECT 1 FROM template_matches m WHERE m.solution_id = s.id)
        """),
    ),
    Seam(
        "problem-unrated",
        # a problem carries no time of its own; its solutions landed with it
        _sql("""
            SELECT p.id FROM problems p WHERE p.status = 'created'
            AND (SELECT min(s.created_at) FROM solutions s WHERE s.problem_id = p.id) < :grace
            AND NOT EXISTS (SELECT 1 FROM difficulty_ratings r WHERE r.problem_id = p.id)
        """),
    ),
    Seam(
        "request-unanswered",
        _sql("""
            SELECT r.id, r.problem_id FROM retirement_requests r
            JOIN problems p ON p.id = r.problem_id
            WHERE p.status = 'created' AND r.created_at < :grace
            AND NOT EXISTS (SELECT 1 FROM problem_keeps k
                WHERE k.problem_id = r.problem_id AND k.created_at > r.created_at)
        """),
    ),
]

KNOWLEDGE = [
    Seam(
        "test-without-stint",
        _sql("""
            SELECT a.id, a.measure FROM answers a
            JOIN questions q ON q.id = a.question_id JOIN subtopics s ON s.id = q.subtopic_id
            WHERE a.measure IN ('baseline', 'placement') AND a.created_at < :day
            AND NOT EXISTS (SELECT 1 FROM stints t WHERE t.user_id = a.user_id
                AND t.mode::text = a.measure::text AND t.topic_id = s.topic_id)
        """),
    ),
    Seam(
        "delayed-without-baseline",
        _sql("""
            SELECT a.id FROM answers a
            JOIN questions q ON q.id = a.question_id JOIN subtopics s ON s.id = q.subtopic_id
            WHERE a.measure = 'delayed' AND NOT EXISTS (
                SELECT 1 FROM answers b
                JOIN questions bq ON bq.id = b.question_id
                JOIN subtopics bs ON bs.id = bq.subtopic_id
                WHERE b.user_id = a.user_id AND b.measure = 'baseline'
                AND bs.topic_id = s.topic_id)
        """),
    ),
    Seam(
        "question-lesson-missing",
        _sql("""
            SELECT q.id, q.lesson FROM questions q
            WHERE q.retired_at IS NULL AND q.lesson IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM lessons l WHERE l.module_id = q.module_id
                AND l.slug = split_part(q.lesson, '#', 1) AND l.retired_at IS NULL)
        """),
    ),
    Seam(
        "focus-retired",
        _sql("""
            SELECT f.id, f.user_id FROM (
                SELECT DISTINCT ON (user_id) * FROM focuses
                ORDER BY user_id, at DESC, appended DESC
            ) f
            LEFT JOIN modules m ON m.id = f.module_id
            LEFT JOIN topics t ON t.id = f.topic_id
            LEFT JOIN subtopics s ON s.id = f.subtopic_id
            WHERE m.retired_at IS NOT NULL OR t.retired_at IS NOT NULL
            OR s.retired_at IS NOT NULL
        """),
    ),
    Seam(
        "order-unknown-module",
        _sql("""
            SELECT o.id, named.id FROM (
                SELECT DISTINCT ON (user_id) * FROM module_orders
                ORDER BY user_id, at DESC, appended DESC
            ) o, unnest(o.module_ids) AS named(id)
            WHERE NOT EXISTS (SELECT 1 FROM modules m
                WHERE m.id = named.id AND m.retired_at IS NULL)
        """),
    ),
    Seam(
        "exam-outside-module",
        _sql("""
            SELECT e.id FROM certification_exams e JOIN topics t ON t.id = e.topic_id
            WHERE t.module_id <> e.module_id
        """),
    ),
]


def _unpruned(root: Database, now: datetime) -> Found:
    # a day past the year: the daily timer has had its run
    return [(one,) for one in idle_users(root, now - timedelta(days=1))]


AI_AND_ACCOUNT = [
    Seam(
        "ai-attempt-ungraded",
        _sql("""
            SELECT a.id FROM ai_attempts a WHERE a.created_at < :hour
            AND NOT EXISTS (SELECT 1 FROM ai_attempt_gradings g WHERE g.ai_attempt_id = a.id)
        """),
    ),
    Seam(
        "ai-hidden-overspent",
        _sql("""
            SELECT s.id, count(g.*) FROM ai_sittings s
            LEFT JOIN ai_attempts a ON a.ai_sitting_id = s.id AND a.set = 'hidden'
            LEFT JOIN ai_attempt_gradings g ON g.ai_attempt_id = a.id AND g.fault IS NULL
            GROUP BY s.id, s.hidden_gradings, s.ended_at
            HAVING count(g.*) > s.hidden_gradings
            OR (s.ended_at IS NULL AND count(g.*) >= s.hidden_gradings)
        """),
    ),
    Seam(
        "ai-task-without-reference",
        _sql("""
            SELECT t.id FROM ai_tasks t WHERE t.status = 'created' AND NOT EXISTS (
                SELECT 1 FROM ai_gradings g WHERE g.ai_task_id = t.id
                AND g.component = 'reference' AND g.set = 'hidden')
        """),
    ),
    Seam("account-unpruned", _unpruned),
]

SEAMS = [*SITTING, *FAILURE, *CARDS, *CORPUS, *KNOWLEDGE, *AI_AND_ACCOUNT]

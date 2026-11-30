from datetime import datetime

from sqlalchemy import ColumnElement, insert, select, update

from climb.log.ai_table import (
    ai_attempt_ablations,
    ai_attempt_case_results,
    ai_attempt_gradings,
    ai_attempts,
    ai_decisions,
    ai_sittings,
)
from climb.log.users import known
from climb.schema import AIAttempt, AIAttemptGrading, AIDecision, AISitting
from climb.storage import Database


class AISittingStore:
    """A learner's AI sittings, revised only by their end, and the AI attempts
    and gradings, append-only."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def open(self, record: AISitting) -> None:
        with self.root.begin() as conn:
            known(conn, record.user_id)
            conn.execute(insert(ai_sittings).values(record.model_dump()))

    def end(self, id: str, at: datetime) -> None:
        with self.root.begin() as conn:
            conn.execute(
                update(ai_sittings)
                .where(ai_sittings.c.id == id, ai_sittings.c.ended_at.is_(None))
                .values(ended_at=at)
            )

    def get(self, id: str) -> AISitting | None:
        found = self.sittings(where=ai_sittings.c.id == id)
        return found[0] if found else None

    def running(
        self, user_id: str, ai_task_id: str, variant_id: str | None = None
    ) -> AISitting | None:
        found = self.sittings(
            user_id,
            where=(ai_sittings.c.ai_task_id == ai_task_id)
            & ai_sittings.c.ai_task_variant_id.is_not_distinct_from(variant_id)
            & ai_sittings.c.ended_at.is_(None),
        )
        return found[0] if found else None

    def sittings(
        self, user_id: str | None = None, *, where: ColumnElement[bool] | None = None
    ) -> list[AISitting]:
        query = select(ai_sittings).order_by(ai_sittings.c.started_at, ai_sittings.c.id)
        if user_id is not None:
            query = query.where(ai_sittings.c.user_id == user_id)
        if where is not None:
            query = query.where(where)
        with self.root.connect() as conn:
            return [AISitting.model_validate(dict(row)) for row in conn.execute(query).mappings()]

    def submit(self, attempt: AIAttempt) -> None:
        with self.root.begin() as conn:
            conn.execute(insert(ai_attempts).values(attempt.model_dump()))

    def graded(self, grading: AIAttemptGrading) -> None:
        with self.root.begin() as conn:
            conn.execute(
                insert(ai_attempt_gradings).values(
                    grading.model_dump(mode="json", exclude={"cases", "ablations"})
                )
            )
            if grading.cases:
                conn.execute(
                    insert(ai_attempt_case_results),
                    [
                        one.model_dump() | {"ai_attempt_grading_id": grading.id, "position": n}
                        for n, one in enumerate(grading.cases)
                    ],
                )
            if grading.ablations:
                conn.execute(
                    insert(ai_attempt_ablations),
                    [
                        one.model_dump() | {"ai_attempt_grading_id": grading.id, "position": n}
                        for n, one in enumerate(grading.ablations)
                    ],
                )

    def decide(self, decision: AIDecision) -> None:
        with self.root.begin() as conn:
            conn.execute(insert(ai_decisions).values(decision.model_dump()))

    def decisions(self, user_id: str, ai_sitting_id: str | None = None) -> list[AIDecision]:
        query = (
            select(ai_decisions)
            .where(ai_decisions.c.user_id == user_id)
            .order_by(ai_decisions.c.appended)
        )
        if ai_sitting_id is not None:
            query = query.where(ai_decisions.c.ai_sitting_id == ai_sitting_id)
        with self.root.connect() as conn:
            return [AIDecision.model_validate(dict(row)) for row in conn.execute(query).mappings()]

    def attempts(self, user_id: str, ai_sitting_id: str | None = None) -> list[AIAttempt]:
        query = (
            select(ai_attempts)
            .where(ai_attempts.c.user_id == user_id)
            .order_by(ai_attempts.c.appended)
        )
        if ai_sitting_id is not None:
            query = query.where(ai_attempts.c.ai_sitting_id == ai_sitting_id)
        with self.root.connect() as conn:
            return [AIAttempt.model_validate(dict(row)) for row in conn.execute(query).mappings()]

    def gradings(self, user_id: str, ai_sitting_id: str | None = None) -> list[AIAttemptGrading]:
        theirs = select(ai_attempts.c.id).where(ai_attempts.c.user_id == user_id)
        if ai_sitting_id is not None:
            theirs = theirs.where(ai_attempts.c.ai_sitting_id == ai_sitting_id)
        query = (
            select(ai_attempt_gradings)
            .where(ai_attempt_gradings.c.ai_attempt_id.in_(theirs))
            .order_by(ai_attempt_gradings.c.appended)
        )
        with self.root.connect() as conn:
            rows = [dict(row) for row in conn.execute(query).mappings()]
            results = conn.execute(
                select(ai_attempt_case_results)
                .where(ai_attempt_case_results.c.ai_attempt_grading_id.in_([r["id"] for r in rows]))
                .order_by(ai_attempt_case_results.c.position)
            ).mappings()
            cases: dict[str, list[dict[str, object]]] = {}
            for one in results:
                cases.setdefault(one["ai_attempt_grading_id"], []).append(dict(one))
            removed = conn.execute(
                select(ai_attempt_ablations)
                .where(ai_attempt_ablations.c.ai_attempt_grading_id.in_([r["id"] for r in rows]))
                .order_by(ai_attempt_ablations.c.position)
            ).mappings()
            ablations: dict[str, list[dict[str, object]]] = {}
            for one in removed:
                ablations.setdefault(one["ai_attempt_grading_id"], []).append(dict(one))
        return [
            AIAttemptGrading.model_validate(
                row
                | {
                    "cases": cases.get(row["id"]) if row["set"] == "visible" else None,
                    "ablations": ablations.get(row["id"], []),
                }
            )
            for row in rows
        ]

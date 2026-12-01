from typing import Any

from sqlalchemy import insert, select
from sqlalchemy.dialects.postgresql import insert as upsert

from climb.ai_tasks.table import (
    ai_decision_measures,
    ai_drafts,
    ai_gradings,
    ai_site_outcomes,
    ai_task_cases,
    ai_task_variants,
    ai_tasks,
)
from climb.ids import new_id
from climb.log.model_recordings import ModelRecordingLog
from climb.schema import (
    AIDecisionMeasure,
    AIDraft,
    AIGrading,
    AISiteOutcome,
    AITask,
    AITaskCase,
    AITaskVariant,
    Configuration,
    MachineProvenance,
    ModelRecording,
)
from climb.schema.ai_task import LandingCall
from climb.storage import Database, Log


class AIDraftStore:
    """Working state: an AI draft is revised as each step answers."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def put(self, draft: AIDraft) -> None:
        row = {
            "id": draft.id,
            "state": draft.state,
            "gate": draft.gate,
            "ai_task_id": draft.ai_task_id,
            "body": draft.model_dump(mode="json"),
        }
        with self.root.begin() as conn:
            conn.execute(
                upsert(ai_drafts).values(row).on_conflict_do_update(index_elements=["id"], set_=row)
            )

    def get(self, id: str) -> AIDraft | None:
        with self.root.connect() as conn:
            body = conn.execute(select(ai_drafts.c.body).where(ai_drafts.c.id == id)).scalar()
        return None if body is None else AIDraft.model_validate(body)

    def all(self) -> list[AIDraft]:
        with self.root.connect() as conn:
            bodies = conn.execute(select(ai_drafts.c.body).order_by(ai_drafts.c.id)).scalars()
            return [AIDraft.model_validate(body) for body in bodies]


GENERATION = tuple(f"generation_{name}" for name in Configuration.model_fields)


def _row(task: AITask) -> dict[str, Any]:
    """The task's columns: its hosted model is one column per field."""
    row = task.model_dump(exclude={"generation"})
    named = (
        task.generation.model_dump()
        if task.generation
        else dict.fromkeys(Configuration.model_fields)
    )
    return row | {f"generation_{name}": value for name, value in named.items()}


def _task(row: dict[str, Any]) -> AITask:
    named = {column.removeprefix("generation_"): row.pop(column) for column in GENERATION}
    generation = Configuration.model_validate(named) if named["model"] is not None else None
    return AITask.model_validate(row | {"generation": generation})


class AITaskStore:
    def __init__(self, root: Database) -> None:
        self.root = root

    def land(
        self,
        task: AITask,
        cases: list[AITaskCase],
        gradings: list[AIGrading],
        recordings: list[LandingCall] | None = None,
    ) -> None:
        with self.root.transaction():
            with self.root.begin() as conn:
                conn.execute(insert(ai_tasks).values(_row(task)))
                conn.execute(insert(ai_task_cases), [case.model_dump() for case in cases])
                conn.execute(insert(ai_gradings), [one.model_dump() for one in gradings])
            log = ModelRecordingLog(self.root)
            for one in recordings or ():
                call = one.call
                if call.response is None:
                    raise ValueError("a landing recording requires a model response")
                log.append(
                    ModelRecording(
                        **MachineProvenance.of(call).model_dump(),
                        id=new_id(),
                        created_at=call.created_at,
                        ai_task_id=task.id,
                        request=one.request,
                        response=call.response,
                        tokens=(call.input_tokens or 0) + (call.output_tokens or 0),
                    )
                )

    def tasks(self, kind: str | None = None) -> list[AITask]:
        query = select(ai_tasks).order_by(ai_tasks.c.created_at, ai_tasks.c.id)
        if kind is not None:
            query = query.where(ai_tasks.c.kind == kind)
        with self.root.connect() as conn:
            return [_task(dict(row)) for row in conn.execute(query).mappings()]

    def cases(self, ai_task_id: str) -> list[AITaskCase]:
        query = (
            select(ai_task_cases)
            .where(ai_task_cases.c.ai_task_id == ai_task_id)
            .order_by(ai_task_cases.c.position)
        )
        with self.root.connect() as conn:
            return [AITaskCase.model_validate(dict(row)) for row in conn.execute(query).mappings()]

    def gradings(self, ai_task_id: str) -> list[AIGrading]:
        query = (
            select(ai_gradings)
            .where(ai_gradings.c.ai_task_id == ai_task_id)
            .order_by(ai_gradings.c.appended)
        )
        with self.root.connect() as conn:
            rows = conn.execute(query).mappings()
            return [AIGrading.model_validate(dict(row)) for row in rows]

    def measured(self, measure: AIDecisionMeasure) -> None:
        with self.root.begin() as conn:
            conn.execute(insert(ai_decision_measures).values(measure.model_dump()))

    def measures(self, ai_task_id: str | None = None) -> list[AIDecisionMeasure]:
        query = select(ai_decision_measures).order_by(ai_decision_measures.c.appended)
        if ai_task_id is not None:
            query = query.where(ai_decision_measures.c.ai_task_id == ai_task_id)
        with self.root.connect() as conn:
            rows = conn.execute(query).mappings()
            return [AIDecisionMeasure.model_validate(dict(row)) for row in rows]

    def planted(self, variant: AITaskVariant) -> None:
        with self.root.begin() as conn:
            conn.execute(insert(ai_task_variants).values(variant.model_dump()))

    def variants(self, ai_task_id: str | None = None) -> list[AITaskVariant]:
        query = select(ai_task_variants).order_by(ai_task_variants.c.appended)
        if ai_task_id is not None:
            query = query.where(ai_task_variants.c.ai_task_id == ai_task_id)
        with self.root.connect() as conn:
            rows = conn.execute(query).mappings()
            return [AITaskVariant.model_validate(dict(row)) for row in rows]


class AIOutcomeLog(Log[AISiteOutcome]):
    def __init__(self, root: Database) -> None:
        super().__init__(root, ai_site_outcomes, AISiteOutcome)

    def for_writing(self, writing_id: str) -> list[AISiteOutcome]:
        return self.where(ai_site_outcomes.c.writing_id == writing_id)

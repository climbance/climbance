"""A runnable design decision's key: the reference graded on the hidden set
with one stage kept and removed. `concepts/ai-activities/design-decisions.md`.
"""

import json
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from climb_harness import AITask, Grading, Launch, Models, grade, task_from

from climb.ai_tasks.served import Exchange, harness_task, task_json
from climb.ai_tasks.store import AITaskStore
from climb.ids import new_id
from climb.schema import AIDecisionMeasure, AITaskCase
from climb.schema import AITask as StoredTask

# the stage whose keeping a task of each interface asks the learner to decide
DECISIONS = {"retrieval": "rerank"}

type Json = dict[str, Any]
# the task, the reference's code and the stage, to the measured designs
type Measure = Callable[[AITask, str, str], Json]


class Unmeasured(Exception):
    pass


def kept_wins(score_high: float) -> bool:
    # the stage wins only when removing it drops the score beyond the noise;
    # otherwise the cheaper design wins
    return score_high < 0


def measured_json(grading: Grading, stage: str) -> Json:
    if grading.error:
        raise Unmeasured(f"the reference failed: {grading.error[:300]}")
    found = [a for a in grading.ablations if a.stage == stage]
    if not found:
        raise Unmeasured(f"the reference declares no {stage!r}")
    (removed,) = found
    if removed.error:
        raise Unmeasured(f"the reference without {stage!r} failed: {removed.error[:300]}")
    return {
        "kept_score": grading.score,
        "kept_cost": grading.cost,
        "removed_score": removed.score,
        "removed_cost": removed.cost,
        "score_low": removed.score_change[0],
        "score_high": removed.score_change[1],
    }


def local_measure(launch: Launch, models: Models) -> Measure:
    def measure(task: AITask, code: str, stage: str) -> Json:
        graded = grade(task, code, launch=launch, models=models, ablate=True, stages=(stage,))
        return measured_json(graded, stage)

    return measure


def answered(request: Json, launch: Launch, models: Models) -> Json:
    """The server's end: a request holding the task and `measure`, the
    reference's code and the stage."""
    asked = request["measure"]
    return local_measure(launch, models)(task_from(request["task"]), asked["code"], asked["stage"])


def server_measure(exchange: Exchange) -> Measure:
    def measure(task: AITask, code: str, stage: str) -> Json:
        request = {"task": task_json(task), "measure": {"code": code, "stage": stage}}
        reply = json.loads(exchange(json.dumps(request).encode()))
        if "refused" in reply:
            raise Unmeasured(reply["refused"])
        return reply["measure"]

    return measure


@dataclass(frozen=True)
class Measuring:
    measure: Measure

    def __call__(self, ai_task_id: str, task: AITask, code: str, stage: str) -> AIDecisionMeasure:
        found = self.measure(task, code, stage)
        return AIDecisionMeasure(
            id=new_id(),
            created_at=datetime.now(UTC),
            ai_task_id=ai_task_id,
            stage=stage,
            kept_wins=kept_wins(found["score_high"]),
            **found,
        )


def measured(
    store: AITaskStore,
    measuring: Measuring,
    task: StoredTask,
    cases: Sequence[AITaskCase],
    say: Callable[[str], None],
) -> AIDecisionMeasure | None:
    """Measures the task's design decision on its stored reference, and
    stores the key. A failure is said and stores nothing, so a later run
    measures the task again."""
    stage = DECISIONS.get(task.interface)
    if stage is None:
        return None
    try:
        found = measuring(task.id, harness_task(task, cases), task.reference_code, stage)
    except Exception as failed:
        say(f"{task.id}: not measured: {failed}")
        return None
    store.measured(found)
    winner = stage if found.kept_wins else "none"
    say(
        f"{task.id}: {stage} {found.kept_score:.3f} at {found.kept_cost:.1f} inputs, "
        f"none {found.removed_score:.3f} at {found.removed_cost:.1f}; {winner} wins"
    )
    return found

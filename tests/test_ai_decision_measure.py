from pathlib import Path

import pytest
from climb_harness import launch_locally, load_task
from test_api_ai_sittings import KEYWORD, landed

from climb.ai_tasks import AITaskStore
from climb.ai_tasks.decision import (
    Measuring,
    Unmeasured,
    answered,
    local_measure,
    measured,
    server_measure,
)
from climb.ai_tasks.served import harness_task, task_json

HARNESS = Path(__file__).parents[1] / "packages" / "harness" / "tests" / "retrieval"


class NoModels:
    def embed(self, texts: list[str]) -> list[list[float]]:
        raise AssertionError("the components here call no model")

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return [0.0] * len(documents)

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return sum(len(query.split()) + len(d.split()) for d in documents)


def test_a_stage_whose_removal_drops_the_score_wins():
    """Without `rerank` the staged component answers in id order, and scores
    less."""
    task = load_task(HARNESS / "task.json")
    measure = Measuring(local_measure(launch_locally, NoModels()))

    found = measure("t1", task, (HARNESS / "staged.py").read_text(), "rerank")

    assert found.kept_score > found.removed_score
    assert found.score_high < 0 and found.kept_wins
    assert found.kept_cost > found.removed_cost


def test_a_reference_declaring_no_such_stage_is_not_measured():
    """A decision about a stage the reference lacks has no second design."""
    task = load_task(HARNESS / "task.json")
    measure = Measuring(local_measure(launch_locally, NoModels()))

    with pytest.raises(Unmeasured):
        measure("t1", task, KEYWORD, "rerank")


def test_a_failed_measure_stores_nothing(database):
    """The task stays unkeyed, so the next `climb ai-task measure` runs it."""
    task = landed(database)
    store = AITaskStore(database)
    said: list[str] = []

    found = measured(
        store,
        Measuring(local_measure(launch_locally, NoModels())),
        task,
        store.cases(task.id),
        said.append,
    )

    assert found is None and store.measures(task.id) == []
    assert "not measured" in said[0]


def test_the_server_s_refusal_reaches_the_laptop(database):
    """The server answers a reference it could not measure with its reason."""
    task = landed(database)
    store = AITaskStore(database)
    refused = server_measure(lambda request: b'{"refused": "the reference declares no rerank"}')

    with pytest.raises(Unmeasured, match="declares no rerank"):
        refused(harness_task(task, store.cases(task.id)), KEYWORD, "rerank")


def test_the_server_measures_from_the_request_alone():
    """`climb ai-task grade` answers a `measure` request as a landing's."""
    task = load_task(HARNESS / "task.json")
    request = {
        "task": task_json(task),
        "measure": {"code": (HARNESS / "staged.py").read_text(), "stage": "rerank"},
    }

    found = answered(request, launch_locally, NoModels())

    assert found["kept_score"] > found["removed_score"]

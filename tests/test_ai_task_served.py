import json
from pathlib import Path
from typing import Any, cast

from climb_harness import launch_locally, task_from

from climb.ai_tasks.served import ServerGrades, gradings, task_json

# components that call no model, so no model server is needed
HARNESS = Path(__file__).parents[1] / "packages" / "harness" / "tests" / "retrieval"


def request() -> dict[str, object]:
    return {
        "task": json.loads((HARNESS / "task.json").read_text()),
        "components": {n: (HARNESS / f"{n}.py").read_text() for n in ("reference", "baseline")},
    }


class NoModels:
    def embed(self, texts: list[str]) -> list[list[float]]:
        raise AssertionError("no component here embeds")

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        raise AssertionError("no component here reranks")

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return sum(len(query.split()) + len(d.split()) for d in documents)


def test_each_component_is_graded_twice_on_each_set():
    """Two runs per component and set; only the reference passes hidden."""
    found = gradings(request(), launch_locally, NoModels())
    assert [(g["component"], g["set"], g["run"]) for g in found] == [
        (c, s, r) for c in ("reference", "baseline") for s in ("visible", "hidden") for r in (0, 1)
    ]
    hidden = {g["component"]: g for g in found if g["set"] == "hidden" and g["run"] == 0}
    assert (hidden["reference"]["passed"], hidden["baseline"]["passed"]) == (True, False)
    assert "identifier" in hidden["baseline"]["under_floor"]


def test_the_output_is_json():
    """The gradings cross SSH as JSON, so every value serialises."""
    found = gradings(request(), launch_locally, NoModels())
    assert json.loads(json.dumps(found)) == found


def test_server_grades_asks_once_per_task_and_reads_each_run():
    """One SSH exchange per task: the gradings it returns answer every call."""
    sent: list[bytes] = []
    reply = gradings(request(), launch_locally, NoModels())

    def exchange(body: bytes) -> bytes:
        sent.append(body)
        return json.dumps({"gradings": reply}).encode()

    parts = request()
    components = cast(dict[str, str], parts["components"])
    grades = ServerGrades(components["reference"], components["baseline"], exchange)
    task = task_from(cast(dict[str, Any], parts["task"]))
    runs = [grades(task, components["reference"], "hidden") for _ in range(2)]
    base = grades(task, components["baseline"], "hidden")

    assert len(sent) == 1
    assert json.loads(sent[0])["task"] == task_json(task)
    assert [r.passed for r in runs] == [True, True] and not base.passed
    assert base.score == next(
        g["score"] for g in reply if (g["component"], g["set"]) == ("baseline", "hidden")
    )


def test_a_task_crosses_as_the_json_it_was_read_from():
    """`task_json` inverts `task_from`, so the server grades the same task."""
    task = task_from(cast(dict[str, Any], request()["task"]))
    assert task_from(task_json(task)) == task


def test_a_task_s_budgets_cross_to_the_server():
    """A task graded on the server without its budgets would pass over them."""
    raw = {**cast(dict[str, Any], request()["task"]), "token_budget": 40, "index_budget": 900}
    task = task_from(raw)
    assert (task.token_budget, task.index_budget) == (40, 900)
    assert task_from(task_json(task)) == task

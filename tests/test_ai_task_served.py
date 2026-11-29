import json
from pathlib import Path

from climb_harness import launch_locally

from climb.ai_tasks.served import gradings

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

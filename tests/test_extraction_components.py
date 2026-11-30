import json
from pathlib import Path

import pytest
from climb_harness import AITask, Generated, Grading, Recorded, Recording, grade, load_task

EXTRACTION = Path(__file__).parents[1] / "content" / "ai-tasks" / "extraction"

needs_content = pytest.mark.skipif(
    not EXTRACTION.is_dir(), reason="needs content/, a private repo absent in CI"
)


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(EXTRACTION / "task.json")


def refuse(request: str) -> Generated:
    raise AssertionError(f"a live call: {request[:80]}")


def replayed(task: AITask, name: str) -> Grading:
    stored = json.loads((EXTRACTION / "recordings" / f"{name}.json").read_text())
    recordings = [Recording(r["request"], Generated(r["response"], r["tokens"])) for r in stored]
    code = (EXTRACTION / f"{name}.py").read_text()
    return grade(task, code, generator=Recorded(refuse, recordings, lambda _: None))


@needs_content
def test_the_reference_clears_the_bar_and_every_floor(task):
    """Replayed from the chosen model's answers, the reference passes."""
    result = replayed(task, "reference")
    assert (result.error, result.under_floor, result.passed) == (None, (), True)


@needs_content
def test_the_baseline_fails_the_absent_floor(task):
    """The baseline, stating no rule for an absent field, fails `absent`."""
    result = replayed(task, "baseline")
    assert result.error is None and not result.passed
    assert "absent" in result.under_floor

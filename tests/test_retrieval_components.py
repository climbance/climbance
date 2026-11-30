import os
from pathlib import Path

import pytest
from climb_harness import AITask, grade, load_task
from climb_harness.serve import RemoteModels

RETRIEVAL = Path(__file__).parents[1] / "content" / "ai-tasks" / "retrieval"
# the local models served by `python -m climb_harness.local`, on Python 3.14
MODELS = os.environ.get("CLIMB_HARNESS_MODELS")

needs_both = pytest.mark.skipif(
    not RETRIEVAL.is_dir() or not MODELS,
    reason="needs content/, a private repo absent in CI, and models at CLIMB_HARNESS_MODELS",
)


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(RETRIEVAL / "task.json")


def graded(task: AITask, name: str):
    assert MODELS
    return grade(task, (RETRIEVAL / f"{name}.py").read_text(), models=RemoteModels(MODELS))


@needs_both
def test_the_reference_clears_the_bar_and_every_floor(task):
    """The fixed reference passes the sample's hidden set."""
    result = graded(task, "reference")
    assert (result.error, result.under_floor, result.passed) == (None, (), True)


@needs_both
def test_the_baseline_fails_identifier_and_split(task):
    """The fixed baseline misses the two slices it was written to miss."""
    result = graded(task, "baseline")
    assert result.error is None and not result.passed
    assert {"identifier", "split"} <= set(result.under_floor)


@needs_both
def test_the_working_component_passes_and_its_variant_fails_split(task):
    """A fix task's two forms differ in the fault alone, on `split` alone."""
    clean, variant = graded(task, "working"), graded(task, "variants/no_overlap")
    assert (clean.error, clean.under_floor, clean.passed) == (None, (), True)
    assert variant.error is None and variant.under_floor == ("split",)

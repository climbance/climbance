from pathlib import Path

import pytest
from climb_harness import Ablation, AITask, grade, load_task
from climb_harness.driver import IDENTITIES
from climb_harness.stages import MAX_STAGES, STAGES, declared, paired_interval

HERE = Path(__file__).parent / "retrieval"


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def component(name: str) -> str:
    return (HERE / f"{name}.py").read_text()


def test_a_stage_whose_removal_changes_nothing_is_named(task):
    """`rewrite` leaves every answer as it was, so it did not earn its place."""
    graded = grade(task, component("staged"), ablate=True)
    assert graded.passed
    assert [a.stage for a in graded.ablations] == ["rewrite", "rerank"]
    assert graded.unearned == ("rewrite",)


def test_a_stage_whose_removal_drops_the_score_earns_its_place(task):
    """Without `rerank` the search's id order answers, and the score falls."""
    graded = grade(task, component("staged"), ablate=True)
    removed = {a.stage: a for a in graded.ablations}["rerank"]
    assert removed.score < graded.score
    assert removed.score_change[1] < 0 and removed.earned


def test_only_the_stages_the_code_defines_are_removed(task):
    """The reference defines no stage, so a grading reruns nothing."""
    assert declared(task, component("reference")) == []
    assert grade(task, component("reference"), ablate=True).ablations == ()


def test_a_grading_without_ablate_runs_no_ablation(task):
    """A visible grading stays one run."""
    assert grade(task, component("staged"), "visible").ablations == ()


def test_each_case_reports_the_model_inputs_it_sent(task):
    """The driver tallies each case's reranked documents as its cost."""

    class Models:
        def embed(self, texts: list[str]) -> list[list[float]]:
            return [[0.0] for _ in texts]

        def rerank(self, query: str, documents: list[str]) -> list[float]:
            return [0.0 for _ in documents]

        def embed_tokens(self, texts: list[str]) -> int:
            return sum(len(t.split()) for t in texts)

        def rerank_tokens(self, query: str, documents: list[str]) -> int:
            return sum(len(query.split()) + len(d.split()) for d in documents)

    graded = grade(task, component("staged"), "visible", models=Models())
    assert graded.cases is not None
    assert {c.cost for c in graded.cases} == {len(task.documents)}
    assert graded.cost == len(task.documents)


def test_a_cheaper_removal_does_not_earn_the_place():
    """A stage earns its place on cost only when removing it raises the cost."""
    cheaper = Ablation(
        stage="rerank", score=1.0, cost=1, score_change=(0.0, 0.0), cost_change=(-9, -8)
    )
    dearer = Ablation(
        stage="rewrite", score=1.0, cost=1, score_change=(0.0, 0.0), cost_change=(1, 2)
    )
    assert (cheaper.earned, dearer.earned) == (False, True)


def test_the_paired_interval_is_the_mean_and_its_paired_error():
    """Differences 1, 0, 0, 0 give 0.25 ± 1.96 × 0.25."""
    low, high = paired_interval([1.0, 1.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0])
    assert (round(low, 4), round(high, 4)) == (-0.24, 0.74)


def test_every_stage_has_an_identity_and_no_interface_declares_too_many():
    """The driver imports nothing from the package, so the lists can drift."""
    assert {i: set(s) for i, s in STAGES.items()} == {i: set(s) for i, s in IDENTITIES.items()}
    assert all(len(s) <= MAX_STAGES for s in STAGES.values())

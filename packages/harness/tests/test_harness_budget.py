from dataclasses import replace
from pathlib import Path

import pytest
from climb_harness import AITask, grade, load_task
from test_harness_gateway import EMBEDDING, Words

HERE = Path(__file__).parent / "retrieval"


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def test_each_case_reports_the_tokens_its_calls_spent(task):
    """The gateway's count of each query's embedding, and of the index's."""
    models = Words(task)
    graded = grade(task, EMBEDDING, "visible", models=models)
    assert graded.cases is not None
    assert [c.tokens for c in graded.cases] == [
        models.embed_tokens([c.input]) for c in task.cases_in("visible")
    ]
    assert graded.index_tokens == models.embed_tokens([d["text"] for d in task.documents])
    assert graded.most_tokens == max(c.tokens for c in graded.cases)


def test_a_submission_clearing_the_bar_over_the_budget_fails(task):
    """One case over the token budget fails the grading, whatever the score."""
    within = grade(task, EMBEDDING, models=Words(task))
    assert within.passed
    tight = replace(task, token_budget=within.most_tokens - 1)

    graded = grade(tight, EMBEDDING, models=Words(task))

    assert not graded.passed and graded.over_budget >= 1
    assert graded.score < within.score


def test_a_case_over_the_budget_scores_as_a_wrong_answer(task):
    """The case's answer is kept and its tokens recorded, and it scores zero."""
    most = grade(task, EMBEDDING, "visible", models=Words(task)).most_tokens
    graded = grade(replace(task, token_budget=most - 1), EMBEDDING, "visible", models=Words(task))
    assert graded.cases is not None
    over = [c for c in graded.cases if c.over_budget]
    assert over and all(c.score == 0.0 and c.answer and c.tokens == most for c in over)


def test_a_budget_the_submission_meets_changes_nothing(task):
    """A case spending exactly its budget is within it."""
    full = grade(task, EMBEDDING, models=Words(task))
    budgeted = replace(task, token_budget=full.most_tokens, index_budget=full.index_tokens)
    assert grade(budgeted, EMBEDDING, models=Words(task)) == full


def test_an_indexing_pass_over_its_budget_fails_every_case(task):
    """An index built past its budget leaves no case answered within it."""
    indexed = grade(task, EMBEDDING, models=Words(task)).index_tokens
    graded = grade(replace(task, index_budget=indexed - 1), EMBEDDING, models=Words(task))
    assert graded.index_over_budget and not graded.passed and graded.score == 0.0

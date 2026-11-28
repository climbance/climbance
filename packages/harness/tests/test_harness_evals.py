from pathlib import Path

import pytest
from climb_harness import AITask, EvalCase, EvalSet, grade_eval, load_task

HERE = Path(__file__).parent / "retrieval"

# the baseline drops digits; no_stem misses an inflected word
VARIANTS = ("baseline", "no_stem")


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def code(name: str) -> str:
    return (HERE / f"{name}.py").read_text()


def graded(task, cases, threshold=1.0):
    eval_set = EvalSet(tuple(EvalCase(q, (d,)) for q, d in cases), threshold)
    return grade_eval(task, eval_set, code("reference"), {n: code(n) for n in VARIANTS})


TYPICAL = ("cleaning a bicycle chain", "d03")
IDENTIFIER = ("error E4013", "e02")
INFLECTED = ("tomatoes", "d02")


def test_an_eval_failing_every_variant_scores_one(task):
    """Each variant fails a case the clean component passes."""
    result = graded(task, [TYPICAL, IDENTIFIER, INFLECTED])
    assert (result.clean_passed, result.caught, result.score) == (True, VARIANTS, 1.0)


def test_a_variant_the_eval_never_tells_apart_is_missed(task):
    """With no inflected query, no_stem passes and counts as missed."""
    result = graded(task, [TYPICAL, IDENTIFIER])
    assert (result.caught, result.score) == (("baseline",), 0.5)
    assert result.variant_scores == {"baseline": 0.5, "no_stem": 1.0}


def test_the_threshold_decides_what_failing_means(task):
    """A threshold at the baseline's score lets the baseline pass."""
    result = graded(task, [TYPICAL, IDENTIFIER], threshold=0.5)
    assert result.caught == ()


def test_an_eval_failing_the_clean_component_scores_zero(task):
    """A wrong expected answer fails every component: a catch shows nothing."""
    result = graded(task, [TYPICAL, IDENTIFIER, INFLECTED, ("error E4012", "e04")])
    assert result.caught == VARIANTS
    assert (result.clean_passed, result.score) == (False, 0.0)


def test_a_variant_that_fails_to_load_is_caught(task):
    """A crash scores every case zero, below any threshold above zero."""
    eval_set = EvalSet((EvalCase(TYPICAL[0], (TYPICAL[1],)),), 1.0)
    result = grade_eval(task, eval_set, code("reference"), {"broken": "def index(:\n"})
    assert (result.caught, result.score) == (("broken",), 1.0)


def test_an_empty_eval_or_a_threshold_outside_the_unit_is_refused():
    """An empty eval passes nothing it could be scored on."""
    with pytest.raises(ValueError, match="at least one case"):
        EvalSet((), 0.5)
    with pytest.raises(ValueError, match="outside"):
        EvalSet((EvalCase("q", ("d",)),), 1.5)


def test_a_clean_component_that_fails_to_load_scores_zero(task):
    """The clean component's error is kept, since the task is at fault."""
    eval_set = EvalSet((EvalCase(TYPICAL[0], (TYPICAL[1],)),), 1.0)
    result = grade_eval(task, eval_set, "def index(:\n", {"baseline": code("baseline")})
    assert result.score == 0.0
    assert "SyntaxError" in (result.clean_error or "")

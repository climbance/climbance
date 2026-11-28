import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from climb_harness import AITask, grade, launch_locally, load_task

HERE = Path(__file__).parent / "retrieval"


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def component(name: str) -> str:
    return (HERE / f"{name}.py").read_text()


def test_the_reference_passes_the_hidden_set(task):
    """The reference clears the bar and every floor on the held-out cases."""
    graded = grade(task, component("reference"))
    assert (graded.passed, graded.score, graded.under_floor) == (True, 1.0, ())


def test_the_baseline_fails_the_floor_it_was_written_to_miss(task):
    """The baseline fails the bar, naming `identifier` under its floor."""
    graded = grade(task, component("baseline"))
    assert not graded.passed
    assert graded.score == 0.7
    assert graded.slice_scores == {"identifier": 0.25, "typical": 1.0}
    assert graded.under_floor == ("identifier",)


def test_a_hidden_grading_names_no_case(task):
    """Per-case hidden results would let a learner fit the set by trial."""
    assert grade(task, component("baseline")).cases is None


def test_a_visible_grading_reports_each_case(task):
    """The visible set shows each case's answer beside its expected answer."""
    graded = grade(task, component("baseline"), "visible")
    assert graded.cases is not None
    assert [(c.id, c.answer, c.expected) for c in graded.cases] == [
        ("v1", ("d01",), ("d01",)),
        ("v2", ("d03",), ("d03",)),
        ("v3", ("e01",), ("e03",)),
    ]


def test_no_expected_answer_enters_the_sandbox(task):
    """The driver is sent the documents and inputs, no expected answer."""
    sent: list[bytes] = []

    def recording(stdin: bytes) -> bytes:
        sent.append(stdin)
        return launch_locally(stdin)

    grade(task, component("reference"), launch=recording)
    lines = [json.loads(line) for line in sent[0].decode().splitlines()]
    assert "expected" not in sent[0].decode()
    assert [line["input"] for line in lines[1:]] == [c.input for c in task.cases_in("hidden")]


@pytest.mark.parametrize("name", ["reference", "baseline", "hash_ordered"])
def test_a_regrade_gives_the_same_score(task, name):
    """Two gradings in separate processes agree to the last digit."""
    script = (
        "import sys; from pathlib import Path; from climb_harness import grade, load_task;"
        f"t = load_task(Path({str(HERE / 'task.json')!r}));"
        f"print(repr(grade(t, Path({str(HERE / (name + '.py'))!r}).read_text())))"
    )
    runs = {
        subprocess.run(
            [sys.executable, "-c", script],
            capture_output=True,
            check=True,
            text=True,
            env={**os.environ, "PYTHONHASHSEED": str(seed)},
        ).stdout
        for seed in (1, 2)
    }
    assert len(runs) == 1


def test_a_case_that_raises_scores_as_wrong(task):
    """One case's exception costs that case alone, and the trace is kept."""
    code = component("reference") + (
        "\n_retrieve = retrieve\n"
        "def retrieve(query, k):\n"
        "    if 'E4021' in query:\n"
        "        raise KeyError(query)\n"
        "    return _retrieve(query, k)\n"
    )
    graded = grade(task, code, "visible")
    assert graded.cases is not None
    assert [c.score for c in graded.cases] == [1.0, 1.0, 0.0]
    assert "KeyError" in (graded.cases[2].error or "")


def test_a_component_that_fails_to_load_fails_every_case(task):
    """An error before the first case scores every case zero."""
    graded = grade(task, "def index(:\n")
    assert (graded.passed, graded.score) == (False, 0.0)
    assert "SyntaxError" in (graded.error or "")


def test_a_slice_without_a_floor_is_refused(task):
    """Every slice a case names has a floor, or it could not fail."""
    with pytest.raises(ValueError, match="no floor"):
        AITask(**{**task.__dict__, "floors": {"typical": 0.8}})

import io
import json

import pytest
from commands import connected, run_cli

from climb.ai_tasks import AIDraftStore
from climb.ai_tasks.served import ServerGrades
from climb.cli import ai_task as AI_TASK
from climb.schema import AIDraft, AIGate, AITaskKind, AIWritingState

MADE: list[Recorded] = []


class Recorded:
    """Stands in for `Writing`, keeping what the command built and wrote."""

    def __init__(self, **kwargs):
        self.kwargs = kwargs
        self.written: list[AIDraft] = []
        MADE.append(self)

    def write(self, draft: AIDraft) -> AIDraft:
        self.written.append(draft)
        return draft


@pytest.fixture
def components(tmp_path):
    for name in ("reference.py", "baseline.py"):
        (tmp_path / name).write_text("def retrieve(query, k): ...\n")
    return str(tmp_path)


@pytest.fixture
def recorded(monkeypatch):
    MADE.clear()
    monkeypatch.setattr(AI_TASK, "Writing", Recorded)
    monkeypatch.delenv(AI_TASK.GRADER, raising=False)
    monkeypatch.delenv(AI_TASK.MODELS, raising=False)
    return MADE


def test_grading_needs_a_model_server(database, monkeypatch, recorded):
    """The server's grading without a model server would grade nothing."""
    connected(database, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "ai-task", "grade")

    assert exit_info.value.code == 2


def test_grading_answers_its_request_as_json(database, monkeypatch, capsys, recorded):
    """The request comes on standard input, the gradings go out as one line."""
    connected(database, monkeypatch)
    monkeypatch.setenv(AI_TASK.MODELS, "http://models:8000")
    monkeypatch.setenv("CLIMB_BROKER", "http://broker:9000")
    monkeypatch.setattr(AI_TASK, "gradings", lambda request, _launch, models: [request, models.url])
    monkeypatch.setattr("sys.stdin", io.StringIO('{"task": "t1"}'))

    run_cli(monkeypatch, "ai-task", "grade")

    assert json.loads(capsys.readouterr().out) == {
        "gradings": [{"task": "t1"}, "http://models:8000"]
    }


def test_drafts_are_listed_by_state(database, monkeypatch, capsys, recorded):
    """`--drafts` reads the store and writes nothing."""
    connected(database, monkeypatch)
    AIDraftStore(database).put(
        AIDraft(id="aw-1", state=AIWritingState.CASED, seed=3, held="the key site timed out")
    )

    run_cli(monkeypatch, "ai-task", "generate", "--drafts")

    assert capsys.readouterr().out.split() == [
        "aw-1",
        "cased",
        "0",
        "cases",
        "the",
        "key",
        "site",
        "timed",
        "out",
    ]
    assert recorded == []


def test_landing_needs_a_grading(database, monkeypatch, recorded):
    """Neither the server's grader nor a model server named: nothing lands."""
    connected(database, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "ai-task", "generate")

    assert exit_info.value.code == 2


def test_each_count_writes_a_new_draft_graded_by_the_server(
    database, monkeypatch, recorded, components
):
    """A named grader wins over a model server."""
    connected(database, monkeypatch)
    monkeypatch.setenv(AI_TASK.GRADER, "-i key grader@host")
    monkeypatch.setenv(AI_TASK.MODELS, "http://models:8000")

    run_cli(
        monkeypatch,
        "ai-task",
        "generate",
        "--count",
        "2",
        "--components",
        components,
        client=object(),
    )

    (writing,) = recorded
    assert len(writing.written) == 2
    assert all(one.state is AIWritingState.DRAFTED for one in writing.written)
    assert isinstance(writing.kwargs["grade"], ServerGrades)


def test_a_resume_carries_only_the_unfinished_drafts(database, monkeypatch, recorded, components):
    """A landed or rejected draft is done."""
    connected(database, monkeypatch)
    monkeypatch.setenv(AI_TASK.MODELS, "http://models:8000")
    store = AIDraftStore(database)
    store.put(AIDraft(id="a", state=AIWritingState.SLICED, seed=1))
    store.put(AIDraft(id="b", state=AIWritingState.REJECTED, seed=1, gate=AIGate.TOO_FEW))

    run_cli(
        monkeypatch,
        "ai-task",
        "generate",
        "--resume",
        "--components",
        components,
        client=object(),
    )

    (writing,) = recorded
    assert [one.id for one in writing.written] == ["a"]


def test_an_extraction_task_uses_ssh_for_landing(database, monkeypatch, recorded, components):
    """The author's command sends the pinned configuration to the server."""
    connected(database, monkeypatch)
    monkeypatch.setenv(AI_TASK.GRADER, "-i key grader@host")
    monkeypatch.setattr(AI_TASK, "ExtractionWriting", Recorded)
    destinations = []

    def over_ssh(destination):
        destinations.append(destination)
        return lambda _body: b""

    monkeypatch.setattr(AI_TASK, "over_ssh", over_ssh)
    run_cli(
        monkeypatch,
        "ai-task",
        "generate",
        "--kind",
        "extraction",
        "--components",
        components,
        client=object(),
    )

    (writing,) = recorded
    assert destinations == [["-i", "key", "grader@host"]]
    assert writing.kwargs["grade"].generation == AI_TASK.GENERATION


def test_an_extraction_resume_carries_only_its_unfinished_drafts(
    database, monkeypatch, recorded, components
):
    """A retrieval draft is left to the retrieval resume."""
    connected(database, monkeypatch)
    monkeypatch.setattr(AI_TASK, "ExtractionWriting", Recorded)
    store = AIDraftStore(database)
    store.put(AIDraft(id="e", state=AIWritingState.SLICED, seed=1, kind=AITaskKind.EXTRACTION))
    store.put(AIDraft(id="r", state=AIWritingState.SLICED, seed=1))

    run_cli(
        monkeypatch,
        "ai-task",
        "generate",
        "--kind",
        "extraction",
        "--resume",
        "--components",
        components,
        client=object(),
    )

    (writing,) = recorded
    assert [one.id for one in writing.written] == ["e"]


def test_a_model_server_grades_the_named_set(monkeypatch):
    """Without a grader, each component is graded locally on the set asked."""
    asked = []
    monkeypatch.setattr(AI_TASK, "grade", lambda task, code, which, models: asked.append(which))
    fixed = AI_TASK.Fixed(reference="r", baseline="b", models={})

    graded = AI_TASK.landing_grade(None, "http://models:8000", fixed)
    graded("task", "code", "hidden")
    graded("task", "code", "visible")

    assert asked == ["hidden", "visible"]

from datetime import UTC, datetime

import pytest
from climb_harness import launch_locally
from helpers import browsing
from test_api_ai_sittings import CASES, DOCUMENTS, NOW, USER, NoModels

from climb.ai_recordings import recorded
from climb.ai_sitting import graded, graders, opened, submitted
from climb.ai_tasks import AITaskStore
from climb.ai_tasks.served import harness_task
from climb.calls import CallLog, Reply
from climb.log import AISittingStore, ModelRecordingLog, whole_log
from climb.log.owned import erased
from climb.schema import AIGrading, AISet, AITask, AITaskCase, Component, Configuration

HOSTED = Configuration(model="vendor/small", effort="default", pin="vendor/fp8", temperature=0.0)

# asks the model for the document id, twice: a regrade has to answer a repeated
# request as the grading before it did
GENERATING = """
import gateway

ids = []

def index(documents, seed):
    ids.extend(d["id"] for d in documents)

def retrieve(query, k):
    first = gateway.generate(query, system="name a document")
    again = gateway.generate(query, system="name a document")
    return [i for i in (first, again) if i in ids][:k]
"""


class Drifting:
    """A hosted model at temperature zero answering a repeated request
    differently, as a real one may: each answer names the next document."""

    def __init__(self) -> None:
        self.sent: list[str] = []

    def __call__(self, *, content: str, **_: object) -> Reply:
        self.sent.append(content)
        return Reply(text=f"d{len(self.sent) % 4}", input_tokens=5, output_tokens=2)


class Unreachable:
    def __call__(self, **_: object) -> Reply:
        raise AssertionError("a regrade calls no model")


class TimesOut:
    def __call__(self, **_: object) -> Reply:
        raise TimeoutError("the provider timed out")


def landed(database) -> AITask:
    task = AITask(
        id="t-ai-gen",
        created_at=NOW,
        kind="retrieval",
        writing_id="w-ai-gen",
        setting="Mallowwake is an invented tidal town.",
        interface="retrieval",
        metric="recall_at_k",
        metric_params={"k": 1},
        interface_params={"k": 1},
        bar=0.9,
        floors={"typical": 0.9, "identifier": 0.9},
        documents=DOCUMENTS,
        seed=7,
        visible_share=0.5,
        reference_code=GENERATING,
        baseline_code=GENERATING,
        models={},
        generation=HOSTED,
    )
    cases = [
        AITaskCase(
            id=f"c{n}", ai_task_id=task.id, position=n, input=q, expected=[key], slice=s, set=which
        )
        for n, (q, key, s, which) in enumerate(CASES)
    ]
    reference = AIGrading(
        id="g-gen",
        created_at=NOW,
        ai_task_id=task.id,
        component=Component.REFERENCE,
        set=AISet.HIDDEN,
        run=0,
        score=1.0,
        slice_scores={"identifier": 1.0, "typical": 1.0},
        under_floor=[],
        passed=True,
    )
    AITaskStore(database).land(task, cases, [reference])
    return task


def now() -> datetime:
    return datetime.now(UTC)


@pytest.fixture
def attempt(database):
    browsing(database, USER)
    task = landed(database)
    store = AISittingStore(database)
    sitting = opened(store, task, user_id=USER, now=NOW)
    return submitted(store, sitting.id, GENERATING, AISet.VISIBLE, user_id=USER, now=NOW)


def grading(database, attempt, transport):
    task = AITaskStore(database).tasks()[0]
    generator = recorded(database, transport, HOSTED, now, ai_attempt_id=attempt.id)
    harnessed = harness_task(task, AITaskStore(database).cases(task.id))
    store = AISittingStore(database)
    return graded(store, harnessed, attempt, graders(launch_locally, NoModels()), now, generator)


def test_a_task_s_hosted_model_is_stored_and_read_back(database):
    landed(database)
    assert AITaskStore(database).tasks()[0].generation == HOSTED


def test_a_regrade_replays_the_attempt_s_recordings_and_calls_no_model(database, attempt):
    """The second grading answers every call from the first's recordings, so
    every case answers as before, though the model now answers otherwise."""
    model = Drifting()
    before = len(CallLog(database).all())
    first = grading(database, attempt, model)
    calls = len(CallLog(database).all())
    again = grading(database, attempt, Unreachable())
    assert first.fault is None and again.fault is None
    assert again.cases == first.cases
    assert len(model.sent) == calls - before == 2 * sum(c[3] is AISet.VISIBLE for c in CASES)
    assert len(CallLog(database).all()) == calls
    assert len(ModelRecordingLog(database).for_attempt(attempt.id)) == len(model.sent)


def test_a_recording_carries_its_call_s_configuration_and_tokens(database, attempt):
    grading(database, attempt, Drifting())
    one = ModelRecordingLog(database).for_attempt(attempt.id)[0]
    assert (one.model, one.pin, one.temperature, one.tokens) == (
        "vendor/small",
        "vendor/fp8",
        0.0,
        7,
    )


def test_a_provider_s_failure_is_a_fault_and_records_nothing(database, attempt):
    """A timeout says nothing about the component, so it spends nothing."""
    failed = grading(database, attempt, TimesOut())
    assert failed.fault is not None and "timed out" in failed.fault
    assert ModelRecordingLog(database).for_attempt(attempt.id) == []


def test_an_attempt_s_recordings_are_exported_and_erased_with_its_calls(database, attempt):
    grading(database, attempt, Drifting())
    exported = whole_log(database, USER)
    assert len(exported.model_recordings) == 4
    assert {r.call_id for r in exported.model_recordings} <= {c.id for c in exported.calls}
    counted = erased(database, USER)
    assert counted["model_recordings"] == 4
    left = {c.id for c in CallLog(database).all()}
    assert not left & {r.call_id for r in exported.model_recordings}


def test_a_task_naming_a_hosted_model_is_refused_with_no_transport(database):
    """With no route to the model the task names, every grading would fault."""
    task = landed(database)
    client = browsing(database, USER)
    client.app.state.ai_grader = lambda *_: pytest.fail("nothing is graded")
    sitting = client.post(f"/api/ai-tasks/{task.id}/sittings").json()["sitting"]["id"]
    response = client.post(
        f"/api/ai-sittings/{sitting}/attempts", json={"code": GENERATING, "set": "visible"}
    )
    assert response.status_code == 503

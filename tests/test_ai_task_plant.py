import json

import pytest
from climb_harness import launch_locally
from test_api_ai_sittings import KEYWORD, NOTHING, NoModels, landed

from climb.ai_tasks import AITaskStore
from climb.ai_tasks import plant as plant_module
from climb.ai_tasks.plant import Planted, answered, local_plant, planted, server_plant

# KEYWORD with one document left out of the index: the `identifier` case's key
SKIPS_D2 = KEYWORD.replace("for d in documents:", "for d in documents[:2] + documents[3:]:")
LOCAL = local_plant(launch_locally, NoModels())


@pytest.fixture(autouse=True)
def faults(monkeypatch):
    monkeypatch.setitem(plant_module.FAULTS, "retrieval", {"skips_d2": "identifier"})


def test_a_variant_failing_its_slice_is_planted(database):
    """The clean form passes, and the variant falls under the floor of the
    slice it was planted to fail."""
    task = landed(database)
    store = AITaskStore(database)

    (one,) = planted(store, LOCAL, task, Planted(KEYWORD, {"skips_d2": SKIPS_D2}), print)

    assert (one.name, one.slice, one.code, one.clean_code) == (
        "skips_d2",
        "identifier",
        SKIPS_D2,
        KEYWORD,
    )
    assert one.slice_scores["identifier"] == 0.0 and one.clean_slice_scores["identifier"] == 1.0
    assert store.variants(task.id) == [one]


def test_a_variant_clearing_its_slice_stores_nothing(database):
    """A fault the task's cases do not catch would be fixed by doing nothing."""
    task = landed(database)
    store = AITaskStore(database)
    said: list[str] = []

    found = planted(store, LOCAL, task, Planted(KEYWORD, {"skips_d2": KEYWORD}), said.append)

    assert found == [] and store.variants(task.id) == []
    assert "not planted" in said[0] and "clears 'identifier'" in said[0]


def test_a_clean_form_failing_the_task_stores_nothing(database):
    """A fix whose clean form fails the bar asks for more than the fault."""
    task = landed(database)
    store = AITaskStore(database)
    said: list[str] = []

    planted(store, LOCAL, task, Planted(NOTHING, {"skips_d2": SKIPS_D2}), said.append)

    assert store.variants(task.id) == [] and "clean form fails" in said[0]


def test_a_planted_variant_is_not_planted_again(database):
    """`climb ai-task plant` runs over every landed task, each time."""
    task = landed(database)
    store = AITaskStore(database)
    forms = Planted(KEYWORD, {"skips_d2": SKIPS_D2})
    planted(store, LOCAL, task, forms, print)

    assert planted(store, LOCAL, task, forms, print) == []
    assert len(store.variants(task.id)) == 1


def test_a_variant_no_fault_names_is_not_planted(database):
    """A file in `variants/` without its slice has no fault to name."""
    task = landed(database)
    store = AITaskStore(database)

    assert planted(store, LOCAL, task, Planted(KEYWORD, {"other": SKIPS_D2}), print) == []


def test_the_server_plants_from_the_request_alone(database):
    """`climb ai-task grade` answers a `plant` request, and the laptop reads
    the reply as its own grading."""
    task = landed(database)
    store = AITaskStore(database)

    def exchange(request: bytes) -> bytes:
        reply = {"plant": answered(json.loads(request), launch_locally, NoModels())}
        return json.dumps(reply).encode()

    (one,) = planted(
        store, server_plant(exchange), task, Planted(KEYWORD, {"skips_d2": SKIPS_D2}), print
    )

    assert one.slice_scores["identifier"] == 0.0

import pytest
from helpers import browsing
from pydantic import ValidationError
from sqlalchemy import func, select
from test_lab_system import CHAIN, SINGLE, ended, laid, practising, scenario, sent

from climb.lab.current import LabStore
from climb.lab.open_lab import OPEN_LAB
from climb.lab.scenario import ScenarioType
from climb.lab.table import labs

USER = "u-4f9c2a"
OTHER = "u-b71e03"


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def put(client, part: str, json: dict):
    return client.put(f"/api/labs/{client.get('/api/lab').json()['id']}/{part}", json=json)


def held(client) -> dict:
    shown = client.get("/api/lab").json()
    return {each["name"]: each for of in ("workers", "inputs") for each in shown[of]}


def test_the_first_visit_creates_an_open_lab(lab, database):
    shown = lab.get("/api/lab").json()

    system = OPEN_LAB.system.model_dump()
    assert {each["name"]: each["code"] for each in shown["workers"]} == system["workers"]
    assert shown["connections"] == system["connections"]
    assert {each["name"]: each["text"] for each in shown["inputs"]} == OPEN_LAB.inputs
    assert lab.get("/api/lab").json() == shown
    with database.connect() as conn:
        assert conn.execute(select(func.count()).select_from(labs)).scalar() == 1


def known(client, *scenarios) -> None:
    """The scenarios the engine holds from now on."""
    client.app.state.lab_scenarios = {each.id: each for each in (OPEN_LAB, *scenarios)}


def create(client, scenario_id: str, client_id: str):
    return client.post("/api/labs", json={"scenario": scenario_id, "client_id": client_id})


def test_labs_from_two_scenarios_are_edited_apart(lab):
    known(lab, scenario())
    free, task = create(lab, "open-lab", "c1").json(), create(lab, "add-one", "c2").json()
    edit = {"code": "mine", "version": 1}
    assert lab.put(f"/api/labs/{task['id']}/workers/add", json=edit).status_code == 200

    assert lab.get(f"/api/labs/{free['id']}").json() == free
    assert lab.get(f"/api/labs/{task['id']}").json()["workers"][0]["code"] == "mine"
    assert (free["about"]["goal"], task["about"]["goal"]) == (None, "Every sum is right.")
    # a second start of the same scenario keeps the first
    again = create(lab, "add-one", "c3").json()
    assert again["id"] != task["id"] and again["workers"][0]["version"] == 1


def test_a_create_sent_twice_makes_one_lab(lab, database):
    first = create(lab, "open-lab", "c1").json()
    assert create(lab, "open-lab", "c1").json() == first
    assert len(lab.get("/api/labs").json()) == 1

    # another user's page may mint the same id
    with practising(database, OTHER) as other:
        assert create(other, "open-lab", "c1").json()["id"] != first["id"]


def test_an_unknown_scenario_creates_no_lab(lab):
    assert create(lab, "gone", "c1").status_code == 404
    assert lab.get("/api/labs").json() == []


def test_the_lab_last_used_is_listed_first_and_opens(lab):
    """A request counts as use, and so does the creation."""
    known(lab, scenario())
    task, free = create(lab, "add-one", "c1").json(), create(lab, "open-lab", "c2").json()

    def order() -> list[str]:
        return [each["id"] for each in lab.get("/api/labs").json()]

    assert order() == [free["id"], task["id"]]
    assert lab.get("/api/lab").json()["id"] == free["id"]

    body = {"client_id": "r1", "versions": {"workers": {"add": 1}, "inputs": {"n": 1}}}
    assert lab.post(f"/api/labs/{task['id']}/requests", json=body).status_code == 200
    ended(lab, task["id"])
    assert order() == [task["id"], free["id"]]
    assert lab.get("/api/lab").json()["id"] == task["id"]


def test_a_corrected_goal_reaches_a_lab_and_its_system_stays(lab):
    known(lab, scenario())
    before = create(lab, "add-one", "c1").json()
    known(lab, scenario(CHAIN, goal="Every sum is one more."))

    after = lab.get(f"/api/labs/{before['id']}").json()
    assert after["about"]["goal"] == "Every sum is one more."
    assert after["workers"] == before["workers"]


def test_a_lab_opens_once_its_scenario_is_gone(lab):
    known(lab, scenario())
    before = create(lab, "add-one", "c1").json()
    known(lab)

    assert lab.get(f"/api/labs/{before['id']}").json() == before | {"about": None}
    assert [each["scenario"] for each in lab.get("/api/labs").json()] == [None]


@pytest.mark.parametrize(
    "wrong",
    [
        {"goal": None},
        {"goal": " "},
        {"type": ScenarioType.OPEN_LAB},
        {"inputs": {}},
        {"inputs": {"n": 1, "m": 2}},
    ],
)
def test_a_scenario_with_a_wrong_goal_or_inputs_is_refused(wrong):
    """A goal belongs to a challenge alone, and each input needs a sample."""
    with pytest.raises(ValidationError):
        scenario(**wrong)


def test_a_later_scenario_changes_no_lab(lab, database):
    before = lab.get("/api/lab").json()

    after = LabStore(database).opened(USER, scenario())
    assert after.model_dump(mode="json") | {"about": before["about"]} == before


def test_an_input_is_typed_as_its_sample_is(lab):
    laid(lab, CHAIN, n=[1])
    assert (held(lab)["n"]["kind"], held(lab)["n"]["text"]) == ("json", "[\n  1\n]")
    laid(lab, CHAIN, n="words")
    assert (held(lab)["n"]["kind"], held(lab)["n"]["text"]) == ("text", "words")


def test_a_saved_edit_is_what_the_next_visit_opens_and_the_next_request_runs(lab):
    laid(lab, SINGLE)
    code = "def add(n):\n    return n + 10\n"
    assert put(lab, "workers/add", json={"code": code, "version": 1}).json() == {"version": 2}
    assert put(lab, "inputs/n", json={"text": "5", "version": 1}).status_code == 200

    assert (held(lab)["add"]["code"], held(lab)["n"]["text"]) == (code, "5")
    sent(lab)
    assert ended(lab)["output"] == 15


def test_a_save_from_an_older_version_is_refused(lab):
    """Two devices edited one worker, and the first save stands."""
    laid(lab, CHAIN)
    assert put(lab, "workers/a", json={"code": "mine", "version": 1}).status_code == 200

    assert put(lab, "workers/a", json={"code": "theirs", "version": 1}).status_code == 409
    assert held(lab)["a"]["code"] == "mine"
    # another part moved on its own
    assert put(lab, "workers/b", json={"code": "b", "version": 1}).status_code == 200


def test_a_save_repeated_after_its_answer_was_lost_changes_nothing(lab):
    laid(lab, SINGLE)
    for _ in range(2):
        answer = put(lab, "workers/add", json={"code": "mine", "version": 1})
        assert answer.json() == {"version": 2}


def test_a_request_from_an_older_page_is_refused(lab):
    """It would run code the page does not show."""
    lab_id = laid(lab, SINGLE)
    put(lab, "workers/add", json={"code": "def add(n):\n    return 0\n", "version": 1})
    stale = {"workers": {"add": 1}, "inputs": {"n": 1}}

    refused = lab.post(f"/api/labs/{lab_id}/requests", json={"client_id": "c1", "versions": stale})
    assert refused.status_code == 409
    assert lab.get(f"/api/labs/{lab_id}/requests/latest").json() is None


def test_a_part_the_lab_lacks_and_a_null_character_are_refused(lab):
    laid(lab, SINGLE)

    assert put(lab, "workers/gone", json={"code": "", "version": 1}).status_code == 404
    assert put(lab, "workers/add", json={"code": "\0", "version": 1}).status_code == 422


def test_another_user_s_lab_reads_as_missing(lab, database):
    lab_id = lab.get("/api/lab").json()["id"]
    other = browsing(database, OTHER)
    edit = {"version": 1, "code": "mine"}
    send = {"client_id": "c1", "versions": {"workers": {}, "inputs": {}}}

    assert other.get("/api/lab").json()["id"] != lab_id
    assert other.get(f"/api/labs/{lab_id}").status_code == 404
    assert other.put(f"/api/labs/{lab_id}/workers/ranker", json=edit).status_code == 404
    assert other.get(f"/api/labs/{lab_id}/requests/latest").status_code == 404
    assert other.get(f"/api/labs/{lab_id}/workers/ranker/revisions").status_code == 404
    assert other.post(f"/api/labs/{lab_id}/requests", json=send).status_code == 404
    assert held(lab)["ranker"]["version"] == 1


def codes(client, worker: str) -> list[tuple[int, str]]:
    path = f"/api/labs/{client.get('/api/lab').json()['id']}/workers/{worker}/revisions"
    return [(each["number"], each["code"]) for each in client.get(path).json()]


def test_a_new_lab_lists_its_first_code_as_each_worker_s_first_revision(lab):
    for name, code in OPEN_LAB.system.workers.items():
        assert codes(lab, name) == [(1, code)]
    lab_id = lab.get("/api/lab").json()["id"]
    assert lab.get(f"/api/labs/{lab_id}/workers/missing/revisions").status_code == 404


def test_a_worker_lists_each_code_that_ran_once(lab):
    """An edit no request ran is not one, nor is an edit to another worker."""
    laid(lab, CHAIN)
    sent(lab, "c1")
    ended(lab)
    first = held(lab)["a"]["code"]
    second = "def a(n):\n    return n + 10\n"
    put(lab, "workers/a", json={"code": "unsent", "version": 1})
    put(lab, "workers/a", json={"code": second, "version": 2})
    sent(lab, "c2")
    ended(lab)
    put(lab, "workers/a", json={"code": first, "version": 3})
    sent(lab, "c3")
    ended(lab)

    assert codes(lab, "a") == [(1, first), (2, second)]
    assert len(codes(lab, "b")) == 1

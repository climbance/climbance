import pytest
from helpers import browsing
from sqlalchemy import func, select
from test_lab_system import CHAIN, SINGLE, ended, laid, practising, sent

from climb.lab.current import LabStore
from climb.lab.starter import STARTER, Starter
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


def test_the_first_visit_copies_the_starter(lab, database):
    shown = lab.get("/api/lab").json()

    system = STARTER.system.model_dump()
    assert {each["name"]: each["code"] for each in shown["workers"]} == system["workers"]
    assert shown["connections"] == system["connections"]
    assert {each["name"]: each["text"] for each in shown["inputs"]} == STARTER.inputs
    assert lab.get("/api/lab").json() == shown
    with database.connect() as conn:
        assert conn.execute(select(func.count()).select_from(labs)).scalar() == 1


def test_a_later_starter_changes_no_lab(lab, database):
    before = lab.get("/api/lab").json()

    after = LabStore(database).opened(USER, Starter(system=SINGLE, inputs={"n": 1}))
    assert after.model_dump(mode="json") == before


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
    assert other.put(f"/api/labs/{lab_id}/workers/ranker", json=edit).status_code == 404
    assert other.get(f"/api/labs/{lab_id}/requests/latest").status_code == 404
    assert other.get(f"/api/labs/{lab_id}/workers/ranker/revisions").status_code == 404
    assert other.post(f"/api/labs/{lab_id}/requests", json=send).status_code == 404
    assert held(lab)["ranker"]["version"] == 1


def codes(client, worker: str) -> list[tuple[int, str]]:
    path = f"/api/labs/{client.get('/api/lab').json()['id']}/workers/{worker}/revisions"
    return [(each["number"], each["code"]) for each in client.get(path).json()]


def test_a_new_lab_lists_the_starter_as_each_worker_s_first_revision(lab):
    for name, code in STARTER.system.workers.items():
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

import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient
from helpers import browsing
from sqlalchemy import func, insert, select, text
from sqlalchemy.exc import IntegrityError
from test_lab_system import (
    ADD,
    BRANCHES,
    CHAIN,
    FAILS,
    SINGLE,
    built,
    laid,
    send,
    sent,
)

from climb.api import create_app
from climb.api.context import SESSION_COOKIE
from climb.lab import recorded
from climb.lab.current import LabStore, filled
from climb.lab.starter import Starter
from climb.lab.store import OUTPUT_KEPT, LabHistory
from climb.lab.table import lab_requests, lab_revisions, labs
from climb.log import erased, named, opened, whole_log

USER = "u-4f9c2a"
OTHER = "u-b71e03"


@pytest.fixture(autouse=True)
def direct(monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)


def latest(client: TestClient):
    """The latest request of the user's one lab."""
    return client.get(f"/api/labs/{client.get('/api/lab').json()['id']}/requests/latest")


def counted(database, table) -> int:
    with database.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


@pytest.fixture
def lab(database):
    return browsing(database, USER)


@pytest.mark.parametrize("system", [SINGLE, CHAIN, BRANCHES], ids=["single", "chain", "branches"])
def test_the_latest_request_reads_back_as_the_send_answered(lab, monkeypatch, system):
    """A reload shows what the send showed, and runs no worker."""
    assert latest(lab).json() is None
    sent = send(lab, system).json()
    monkeypatch.setattr(recorded, "run_request", None)

    assert latest(lab).json() == sent
    assert sent["system"] == system.model_dump()
    assert sent["revision"] == system.revision


def test_a_failed_request_is_recorded_up_to_its_error(lab):
    system = built({"a": ADD, "b": FAILS, "c": ADD}, "n > a.n", "a > b.n", "b > c.n", output="c")
    sent = send(lab, system).json()

    assert latest(lab).json() == sent
    assert [each["worker"] for each in sent["traces"]] == ["a", "b"]
    assert "KeyError: 4" in sent["error"] and sent["output"] is None


def test_one_system_sent_twice_is_one_revision(lab, database):
    send(lab, SINGLE, "c1")
    second = send(lab, SINGLE, "c2", n=5).json()

    assert (counted(database, lab_requests), counted(database, lab_revisions)) == (2, 2)
    assert latest(lab).json() == second


def test_a_repeated_send_answers_from_the_record(lab, database, monkeypatch):
    """Even once the lab was edited, since the first send ran."""
    first = send(lab, SINGLE).json()
    laid(lab, CHAIN)
    monkeypatch.setattr(recorded, "run_request", None)

    assert sent(lab).json() == first
    assert counted(database, lab_requests) == 1


def test_two_sends_of_one_id_at_once_record_one(lab, database, monkeypatch):
    """Both ran, and the later one answers with the record of the first."""
    first = send(lab, SINGLE).json()
    seen = LabHistory.sent
    misses = iter([True])
    monkeypatch.setattr(
        LabHistory, "sent", lambda *given: None if next(misses, False) else seen(*given)
    )

    assert send(lab, SINGLE).json() == first
    assert counted(database, lab_requests) == 1


def test_a_refused_system_and_a_failed_sandbox_leave_no_record(lab, database, monkeypatch):
    assert send(lab, built({"add": ADD}, output="add")).status_code == 422
    monkeypatch.setenv("CLIMB_BROKER", "http://127.0.0.1:9")
    assert send(lab, SINGLE).status_code == 503

    assert (counted(database, lab_requests), counted(database, lab_revisions)) == (0, 1)


@pytest.mark.parametrize(
    "code", ["def a(n):\n    return 'é' * n\n", "def a(n):\n    return ['é' * n]\n"]
)
def test_a_long_output_is_cut_in_the_record_and_whole_for_the_next_worker(lab, code):
    size = "def b(v):\n    return len(v if isinstance(v, str) else v[0])\n"
    system = built({"a": code, "b": size}, "n > a.n", "a > b.v", output="b")
    sent = send(lab, system, n=OUTPUT_KEPT).json()

    first, second = sent["traces"]
    assert first["cut_from"] >= 2 * OUTPUT_KEPT
    assert OUTPUT_KEPT - 2 < len(first["output"].encode()) <= OUTPUT_KEPT
    assert second["inputs"] == {"v": first["output"]} and second["cut_inputs"] == ["v"]
    assert sent["output"] == OUTPUT_KEPT
    assert latest(lab).json() == sent


def test_values_read_back_as_the_worker_returned_them(lab):
    """The order of an object's fields, a null character and a null."""
    code = "def a(n):\n    return {'z': 'x\\0y', 'a': None, 'm': 1.0}\n"
    none = "def b(v):\n    return None\n"
    sent = send(lab, built({"a": code, "b": none}, "n > a.n", "a > b.v", output="b"))

    assert json.dumps(sent.json()["traces"][0]["output"]) == json.dumps(
        {"z": "x\0y", "a": None, "m": 1.0}
    )
    assert sent.json()["output"] is None and sent.json()["error"] is None
    assert latest(lab).text == sent.text


def test_an_error_with_a_null_character_is_recorded(lab):
    code = "def a(n):\n    raise ValueError('x\\0y')\n"

    assert "x\\0y" in send(lab, built({"a": code}, "n > a.n", output="a")).json()["error"]


def test_inputs_over_the_limit_are_refused_before_a_worker_runs(lab, monkeypatch):
    monkeypatch.setattr(recorded, "run_request", None)

    assert send(lab, SINGLE, n="x" * recorded.INPUTS_BYTES).status_code == 422


@pytest.mark.parametrize("text", ["NaN", "{"])
def test_an_input_json_cannot_hold_is_refused(lab, text):
    lab_id = laid(lab, SINGLE)
    lab.put(f"/api/labs/{lab_id}/inputs/n", json={"text": text, "version": 1})

    assert sent(lab).status_code == 422


def test_an_operation_reads_back_by_its_own_revision(lab, database):
    """`api/lab.md`: a worker edited while a request runs leaves it with two."""
    first = send(lab, CHAIN).json()
    edited = CHAIN.model_copy(update={"workers": CHAIN.workers | {"b": ADD}})
    with database.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO lab_revisions (id, created_at, lab_id, revision, inputs, output)"
                " SELECT 'later', now(), lab_id, :hash, inputs, output FROM lab_revisions"
                " WHERE id = (SELECT revision_id FROM lab_requests)"
            ),
            {"hash": edited.revision},
        )
        conn.execute(
            text(
                "INSERT INTO lab_revision_workers SELECT 'later', name, position,"
                " CASE name WHEN 'b' THEN :code ELSE code END FROM lab_revision_workers"
            ),
            {"code": ADD},
        )
        conn.execute(
            text(
                "INSERT INTO lab_revision_connections"
                " SELECT 'later', worker, input, position, source FROM lab_revision_connections"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lab_requests (id, created_at, lab_id, client_id, revision_id, inputs)"
                " SELECT 'mixed', now(), lab_id, 'c2', revision_id, inputs FROM lab_requests"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lab_operations (request_id, position, revision_id, worker, output)"
                " SELECT 'mixed', position, CASE worker WHEN 'b' THEN 'later' ELSE revision_id END,"
                " worker, output FROM lab_operations"
            )
        )
    mixed = latest(lab).json()

    assert [each["revision"] for each in mixed["traces"]] == [first["revision"], edited.revision]
    assert mixed["system"]["workers"]["b"] == ADD


def test_a_lab_is_its_owner_s_alone(lab, database):
    """Another user reads none of it, and may mint the same id."""
    mine = send(lab, SINGLE).json()
    other = browsing(database, OTHER)
    assert latest(other).json() is None

    theirs = send(other, CHAIN).json()
    assert theirs["id"] != mine["id"]
    assert latest(lab).json() == mine


def test_each_lab_keeps_its_own_history(lab, database):
    """One id may name a request in each, and neither lab reads the other's."""
    first = send(lab, SINGLE).json()
    second_id = "l2"
    with database.begin() as conn:
        conn.execute(
            insert(labs).values(id=second_id, created_at=func.now(), user_id=USER, output="b")
        )
        filled(conn, second_id, Starter(system=CHAIN, inputs={"n": 3}))
    path = f"/api/labs/{second_id}/requests"
    assert lab.get(f"{path}/latest").json() is None

    versions = {"workers": {"a": 1, "b": 1}, "inputs": {"n": 1}}
    second = lab.post(path, json={"client_id": "c1", "versions": versions}).json()
    assert second["output"] == 8 and second["id"] != first["id"]
    assert lab.get(f"{path}/latest").json() == second
    assert latest(lab).json() == first


def test_the_lab_joins_the_export_and_the_erasure(lab, database):
    send(lab, CHAIN)
    other = browsing(database, OTHER)
    kept = send(other, CHAIN).json()

    read = whole_log(database, USER)
    (_, revision), (request,) = read.lab_revisions, read.lab_requests
    assert [each.name for each in revision.workers] == list(CHAIN.workers)
    assert [each.worker for each in request.operations] == ["a", "b"]
    assert [[each.name for each in one.inputs] for one in read.labs] == [["n"]]

    left = erased(database, USER)
    assert {name: rows for name, rows in left.items() if name.startswith("lab_")} == {
        "lab_operations": 2, "lab_requests": 1, "lab_revision_connections": 5,
        "lab_revision_workers": 4, "lab_revisions": 2,
        "lab_connections": 2, "lab_inputs": 1, "lab_workers": 2,
    }  # fmt: skip
    assert latest(lab).json() is None
    assert latest(other).json() == kept


def test_a_revision_names_an_output_among_its_workers(lab, database):
    """Checked as the transaction commits, since the revision comes first."""
    send(lab, SINGLE)
    columns = "id, created_at, lab_id, revision, inputs, output"
    row = "SELECT 'other', now(), lab_id, 'r', inputs, 'missing' FROM lab_revisions LIMIT 1"
    with pytest.raises(IntegrityError, match="lab_revisions_output_fkey"), database.begin() as conn:
        conn.execute(text(f"INSERT INTO lab_revisions ({columns}) {row}"))


def test_a_send_whose_connection_dropped_is_recorded(database, serve):
    slow = "import time\n\ndef a(n):\n    time.sleep(1)\n    return n\n"
    named(database, USER)
    client = httpx.Client(
        base_url=serve(create_app(database, features=["lab"])),
        cookies={SESSION_COOKIE: opened(database, USER)},
    )
    system = built({"a": slow}, "n > a.n", output="a")
    lab_id = LabStore(database).opened(USER, Starter(system=system, inputs={"n": 3})).id
    versions = {"workers": {"a": 1}, "inputs": {"n": 1}}
    with client:
        with pytest.raises(httpx.ReadTimeout):
            client.post(
                f"/api/labs/{lab_id}/requests",
                json={"client_id": "c1", "versions": versions},
                timeout=0.4,
            )
        deadline = time.monotonic() + 10
        while (kept := latest(client).json()) is None and time.monotonic() < deadline:
            time.sleep(0.05)
    assert kept is not None and kept["output"] == 3

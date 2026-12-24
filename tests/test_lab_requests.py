import json
import time

import httpx
import pytest
from helpers import browsing
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from test_lab_system import ADD, BRANCHES, CHAIN, FAILS, SINGLE, built

from climb.api import create_app
from climb.api.context import SESSION_COOKIE
from climb.lab import recorded
from climb.lab.store import OUTPUT_KEPT, LabHistory
from climb.lab.system import System
from climb.lab.table import lab_requests, lab_revisions
from climb.log import erased, named, opened, whole_log

USER = "u-4f9c2a"
OTHER = "u-b71e03"
LATEST = "/api/lab/requests/latest"


@pytest.fixture(autouse=True)
def direct(monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)


def send(client, system: System, client_id: str = "c1", **inputs):
    body = {"client_id": client_id, "system": system.model_dump(), "inputs": inputs or {"n": 3}}
    return client.post("/api/lab/requests", json=body)


def counted(database, table) -> int:
    with database.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


@pytest.fixture
def lab(database):
    return browsing(database, USER)


@pytest.mark.parametrize("system", [SINGLE, CHAIN, BRANCHES], ids=["single", "chain", "branches"])
def test_the_latest_request_reads_back_as_the_send_answered(lab, monkeypatch, system):
    """A reload shows what the send showed, and runs no worker."""
    assert lab.get(LATEST).json() is None
    sent = send(lab, system).json()
    monkeypatch.setattr(recorded, "run_request", None)

    assert lab.get(LATEST).json() == sent
    assert sent["system"] == system.model_dump()
    assert sent["revision"] == system.revision


def test_a_failed_request_is_recorded_up_to_its_error(lab):
    system = built({"a": ADD, "b": FAILS, "c": ADD}, "n > a.n", "a > b.n", "b > c.n", output="c")
    sent = send(lab, system).json()

    assert lab.get(LATEST).json() == sent
    assert [each["worker"] for each in sent["traces"]] == ["a", "b"]
    assert "KeyError: 4" in sent["error"] and sent["output"] is None


def test_one_system_sent_twice_is_one_revision(lab, database):
    send(lab, SINGLE, "c1")
    latest = send(lab, SINGLE, "c2", n=5).json()

    assert (counted(database, lab_requests), counted(database, lab_revisions)) == (2, 1)
    assert lab.get(LATEST).json() == latest


def test_a_repeated_send_answers_from_the_record(lab, database, monkeypatch):
    first = send(lab, SINGLE).json()
    monkeypatch.setattr(recorded, "run_request", None)

    assert send(lab, SINGLE).json() == first
    assert counted(database, lab_requests) == 1
    # an old answer to a new question
    assert send(lab, SINGLE, n=3.0).status_code == 409
    assert send(lab, CHAIN).status_code == 409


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
    assert send(lab, SINGLE, wrong=1).status_code == 422
    monkeypatch.setenv("CLIMB_BROKER", "http://127.0.0.1:9")
    assert send(lab, SINGLE).status_code == 503

    assert (counted(database, lab_requests), counted(database, lab_revisions)) == (0, 0)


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
    assert lab.get(LATEST).json() == sent


def test_values_read_back_as_the_worker_returned_them(lab):
    """The order of an object's fields, a null character and a null."""
    code = "def a(n):\n    return {'z': 'x\\0y', 'a': None, 'm': 1.0}\n"
    none = "def b(v):\n    return None\n"
    sent = send(lab, built({"a": code, "b": none}, "n > a.n", "a > b.v", output="b"))

    assert json.dumps(sent.json()["traces"][0]["output"]) == json.dumps(
        {"z": "x\0y", "a": None, "m": 1.0}
    )
    assert sent.json()["output"] is None and sent.json()["error"] is None
    assert lab.get(LATEST).text == sent.text


def test_an_error_with_a_null_character_is_recorded(lab):
    code = "def a(n):\n    raise ValueError('x\\0y')\n"

    assert "x\\0y" in send(lab, built({"a": code}, "n > a.n", output="a")).json()["error"]


def test_inputs_over_the_limit_are_refused_before_a_worker_runs(lab, monkeypatch):
    monkeypatch.setattr(recorded, "run_request", None)

    assert send(lab, SINGLE, n="x" * recorded.INPUTS_BYTES).status_code == 422


def test_a_number_json_does_not_have_is_refused(lab):
    body = {"client_id": "c1", "system": SINGLE.model_dump(), "inputs": {"n": float("nan")}}

    assert lab.post("/api/lab/requests", content=json.dumps(body)).status_code == 422


def test_a_lab_is_its_owner_s_alone(lab, database):
    """Another user reads none of it, and may mint the same id."""
    mine = send(lab, SINGLE).json()
    other = browsing(database, OTHER)
    assert other.get(LATEST).json() is None

    theirs = send(other, CHAIN).json()
    assert theirs["id"] != mine["id"]
    assert lab.get(LATEST).json() == mine


def test_the_lab_joins_the_export_and_the_erasure(lab, database):
    send(lab, CHAIN)
    other = browsing(database, OTHER)
    kept = send(other, CHAIN).json()

    read = whole_log(database, USER)
    (revision,), (request,) = read.lab_revisions, read.lab_requests
    assert [each.name for each in revision.workers] == list(CHAIN.workers)
    assert [each.worker for each in request.operations] == ["a", "b"]

    left = erased(database, USER)
    assert {name: rows for name, rows in left.items() if name.startswith("lab_")} == {
        "lab_operations": 2, "lab_requests": 1, "lab_connections": 2,
        "lab_revision_workers": 2, "lab_revisions": 1,
    }  # fmt: skip
    assert lab.get(LATEST).json() is None
    assert other.get(LATEST).json() == kept


def test_a_revision_names_an_output_among_its_workers(lab, database):
    """Checked as the transaction commits, since the revision comes first."""
    send(lab, SINGLE)
    columns = "id, created_at, user_id, revision, inputs, output"
    row = "SELECT 'other', now(), user_id, 'r', inputs, 'missing' FROM lab_revisions"
    with pytest.raises(IntegrityError, match="lab_revisions_output_fkey"), database.begin() as conn:
        conn.execute(text(f"INSERT INTO lab_revisions ({columns}) {row}"))


def test_a_send_whose_connection_dropped_is_recorded(database, serve):
    slow = "import time\n\ndef a(n):\n    time.sleep(1)\n    return n\n"
    named(database, USER)
    client = httpx.Client(
        base_url=serve(create_app(database, features=["lab"])),
        cookies={SESSION_COOKIE: opened(database, USER)},
    )
    with client:
        with pytest.raises(httpx.ReadTimeout):
            client.post(
                "/api/lab/requests",
                json={
                    "client_id": "c1",
                    "system": built({"a": slow}, "n > a.n", output="a").model_dump(),
                    "inputs": {"n": 3},
                },
                timeout=0.4,
            )
        deadline = time.monotonic() + 10
        while (latest := client.get(LATEST).json()) is None and time.monotonic() < deadline:
            time.sleep(0.05)
    assert latest is not None and latest["output"] == 3

import json
import time
from contextlib import asynccontextmanager
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from helpers import browsing
from sqlalchemy import func, insert, select, text
from sqlalchemy.exc import IntegrityError, ProgrammingError
from test_lab_system import (
    ADD,
    BRANCHES,
    CHAIN,
    FAILS,
    PAIR,
    SINGLE,
    built,
    current,
    ended,
    id_of,
    laid,
    practising,
    scenario,
    send,
    sent,
    taken,
    versions,
)

from climb.api import create_app
from climb.api.context import SESSION_COOKIE
from climb.lab import flow, running
from climb.lab.current import LabStore, filled
from climb.lab.session import SessionFailed
from climb.lab.steps import LabSteps
from climb.lab.store import OUTPUT_KEPT
from climb.lab.table import lab_requests, lab_revisions, labs
from climb.log import erased, named, opened, whole_log

USER = "u-4f9c2a"
OTHER = "u-b71e03"


@pytest.fixture(autouse=True)
def direct(monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)


def latest(client: TestClient):
    """The latest request of the user's one lab."""
    return client.get(f"/api/labs/{current(client)['id']}/requests/latest")


def latest_lab(client: TestClient) -> str:
    return current(client)["id"]


def counted(database, table) -> int:
    with database.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


@pytest.fixture
def lab(database):
    with practising(database, USER) as client:
        yield client


@pytest.fixture
def slow(lab):
    """At the page's own pace, so a request still runs at the next call."""
    lab.app.state.lab_runs.pace = 1
    return lab


def run(client: TestClient, system, client_id: str = "c1", **inputs):
    """One request, as it reads once it has ended."""
    assert send(client, system, client_id, **inputs).status_code == 200
    return ended(client)


@pytest.mark.parametrize("system", [SINGLE, CHAIN, BRANCHES], ids=["single", "chain", "branches"])
def test_a_request_reads_back_whole_once_it_has_ended(lab, monkeypatch, system):
    """A reload shows it, and runs no worker."""
    assert latest(lab).json() is None
    started = send(lab, system).json()
    done = ended(lab)
    monkeypatch.setattr(running, "flowed", None)

    assert latest(lab).json() == done
    assert (started["id"], started["state"], done["state"]) == (done["id"], "running", "finished")
    whole = system.model_copy(
        update={"names": {each: each for each in (*system.inputs, *system.workers)}}
    )
    assert (done["system"], done["revision"]) == (whole.model_dump(), system.revision)
    assert done["inputs"] == {"n": 3} and done["clock"] == done["ended"]


def test_a_failed_request_is_recorded_up_to_its_error(lab):
    system = built({"a": ADD, "b": FAILS, "c": ADD}, "n > a.n", "a > b.n", "b > c.n", output="c")
    done = run(lab, system)

    assert [(each["worker"], each["state"]) for each in done["traces"]] == [
        ("a", "finished"), ("b", "failed"),
    ]  # fmt: skip
    assert done["state"] == "failed"
    assert "KeyError: 4" in done["error"] and done["output"] is None


def test_a_failure_cancels_the_operations_that_had_not_run(lab):
    system = built(
        {"a": FAILS, "b": PAIR}, "n > a.n", "n > b.left", "a > b.right", output="b"
    )  # fmt: skip
    states = {each["worker"]: each["state"] for each in run(lab, system)["traces"]}
    assert states == {"a": "failed", "b": "cancelled"}


def test_one_system_sent_twice_is_one_revision(lab, database):
    run(lab, SINGLE, "c1")
    run(lab, SINGLE, "c2", n=5)
    assert (counted(database, lab_requests), counted(database, lab_revisions)) == (2, 2)


def test_a_request_starts_when_the_one_before_it_ended(lab):
    first, second = run(lab, SINGLE, "c1"), run(lab, SINGLE, "c2")
    assert first["started"] == 0 and second["started"] == first["ended"] > 2


def test_a_repeated_send_answers_from_the_record(lab, database, monkeypatch):
    """Even once the lab was edited, since the first send ran."""
    first = run(lab, SINGLE)
    laid(lab, CHAIN)
    monkeypatch.setattr(running, "startable", None)

    assert sent(lab).json() == first
    assert counted(database, lab_requests) == 1


def test_a_send_repeated_while_its_request_runs_answers_that_request(slow, database):
    first = send(slow, SINGLE).json()
    again = sent(slow).json()
    assert (again["id"], again["state"]) == (first["id"], "running")
    assert counted(database, lab_requests) == 1


def test_another_send_while_a_request_runs_is_refused(slow, database):
    first = send(slow, SINGLE).json()
    refused = sent(slow, "c2")
    assert refused.status_code == 409 and "already running" in refused.text
    assert latest(slow).json()["id"] == first["id"] and counted(database, lab_requests) == 1


def test_a_cancelled_request_ends_with_what_it_had(slow):
    first = send(slow, CHAIN).json()
    path = f"/api/labs/{latest_lab(slow)}/requests/{first['id']}/cancel"
    done = slow.post(path, json={}).json()

    assert done["state"] == "cancelled" and done["ended"] < 1
    assert [(each["worker"], each["state"]) for each in done["traces"]] == [("a", "cancelled")]
    assert slow.post(path, json={}).json() == done
    assert sent(slow, "c2").json()["started"] == done["ended"]


def test_a_request_the_server_stopped_running_reads_as_interrupted(database):
    """The next server finds it running in the record, and runs it no more."""
    with practising(database, USER) as client:
        client.app.state.lab_runs.pace = 1
        send(client, SINGLE)
    with practising(database, USER) as client:
        read = latest(client).json()
        assert read["state"] == "interrupted" and read["ended"] == read["started"]
        assert [each["state"] for each in read["traces"]] == ["interrupted"]
        assert sent(client, "c2").status_code == 200


def test_an_orphaned_request_never_blocks_a_send(database):
    with practising(database, USER) as client:
        client.app.state.lab_runs.pace = 1
        send(client, SINGLE)
    with practising(database, USER) as client:
        assert sent(client, "c2").json()["state"] == "running"


def test_a_sandbox_lost_midway_interrupts_the_request(lab, monkeypatch):
    @asynccontextmanager
    async def lost(workers, **_):
        if workers:
            raise SessionFailed("no slot")
        yield

    monkeypatch.setattr(flow, "opened", lost)
    assert run(lab, SINGLE)["state"] == "interrupted"


@pytest.fixture
def watched(database, serve, request):
    """Two browsers of one user over a real server, since the test client reads
    no response that stays open. The parameter is the clock's pace."""
    named(database, USER)
    app = create_app(database, features=["lab"])
    app.state.lab_runs.pace = getattr(request, "param", 20)
    base, cookies = serve(app), {SESSION_COOKIE: opened(database, USER)}
    with (
        httpx.Client(base_url=base, cookies=cookies, timeout=10) as laptop,
        httpx.Client(base_url=base, cookies=cookies, timeout=10) as phone,
    ):
        yield laptop, phone
        # the server outlives the test, and a request still running would write
        # as the next test empties the tables
        if (left := latest(laptop).json()) and left["state"] == "running":
            path = f"/api/labs/{latest_lab(laptop)}/requests/{left['id']}/cancel"
            assert laptop.post(path, json={}).status_code == 200


def told(stream):
    """Each change a lab's stream tells, as it comes."""
    for line in stream.iter_lines():
        if line.startswith("data: "):
            yield json.loads(line[6:])


def start(client):
    lab = current(client)
    body = {"client_id": uuid4().hex, "versions": versions(lab)}
    return client.post(f"/api/labs/{lab['id']}/requests", json=body).json()


def until_ended(changes):
    seen = []
    for each in changes:
        seen.append(each)
        if each["state"] != "running":
            return seen


def test_a_page_watching_the_lab_sees_each_request_from_its_start(watched):
    """Over one stream, open before the first request and after it."""
    laptop, phone = watched
    with laptop.stream("GET", f"/api/labs/{latest_lab(laptop)}/changes") as stream:
        changes = told(stream)
        assert stream.headers["content-type"].startswith("text/event-stream")
        assert next(changes) is None
        for _ in range(2):
            sent_id = start(phone)["id"]
            seen = until_ended(changes)
            assert {each["id"] for each in seen} == {sent_id}
            assert seen[-1] == latest(phone).json() and seen[-1]["state"] == "finished"
            clocks = [each["clock"] for each in seen]
            assert clocks == sorted(clocks)


async def test_a_change_the_page_already_read_is_not_sent_again(lab, database, monkeypatch):
    """An end is stored before it is told, and a read can fall between."""
    monkeypatch.setattr(running, "SILENT_SECONDS", 0.05)
    done = run(lab, SINGLE)
    runs = running.LabRuns(database)
    changes = runs.changes(USER, latest_lab(lab))
    first = await anext(changes)
    assert first and first.latest and first.latest.id == done["id"]
    runs.tell(latest_lab(lab))
    assert await anext(changes) is None
    await changes.aclose()


# at 20 the request can end before a busy machine sends the cancel
@pytest.mark.parametrize("watched", [1], indirect=True)
def test_a_cancel_reaches_a_page_that_watches(watched):
    laptop, phone = watched
    root = f"/api/labs/{latest_lab(laptop)}"
    with laptop.stream("GET", f"{root}/changes") as stream:
        changes = told(stream)
        assert next(changes) is None
        phone.post(f"{root}/requests/{start(phone)['id']}/cancel", json={})
        assert until_ended(changes)[-1]["state"] == "cancelled"


# 50 ms of work, which a page at normal speed watches for 50 seconds
SLOW = "import time\n\n\ndef run(n):\n    time.sleep(0.05)\n    return n + 1\n"


def test_fast_forward_ends_the_waiting_and_keeps_the_simulated_times(slow):
    system = built({"a": SLOW, "b": ADD}, "n > a.n", "a > b.n", output="b")
    path = f"/api/labs/{latest_lab(slow)}/requests/{send(slow, system, n=3).json()['id']}"
    began = time.monotonic()
    # the first value is still on its way
    assert slow.post(f"{path}/fast-forward", json={}).status_code == 200
    assert slow.post(f"{path}/fast-forward", json={}).status_code == 200
    done = ended(slow)
    assert time.monotonic() - began < 5

    first, second = done["traces"]
    assert (done["state"], done["output"]) == ("finished", 5)
    assert first["started"] == 1 and first["ended"] - first["started"] >= 50
    assert second["started"] == pytest.approx(first["ended"] + 1)
    assert done["ended"] == pytest.approx(second["ended"] + 1)
    # an ended request stays as it is, and the next one starts at normal speed
    assert slow.post(f"{path}/fast-forward", json={}).json() == done
    assert sent(slow, "c2").json()["state"] == "running"
    time.sleep(0.4)
    assert latest(slow).json()["state"] == "running"


def test_a_fast_forward_midway_reaches_a_page_that_watches(watched):
    laptop, phone = watched
    root = f"/api/labs/{latest_lab(laptop)}"
    code = "import time\n\n\ndef run(report):\n    time.sleep(1)\n    return []\n"
    splitter = id_of(current(phone), "splitter")
    phone.put(f"{root}/workers/{splitter}", json={"draft": code, "draft_version": 1})
    applying = phone.post(
        f"{root}/workers/{splitter}/apply", json={"draft_version": 2, "worker_revision": 1}
    )
    assert applying.status_code == 200
    with laptop.stream("GET", f"{root}/changes") as stream:
        changes = told(stream)
        assert next(changes) is None
        began = start(phone)
        # the code has run, and its thousand simulated seconds are passing
        assert any(each["clock_until"] > began["started"] + 1000 for each in changes)
        phone.post(f"{root}/requests/{began['id']}/fast-forward", json={})
        assert until_ended(changes)[-1]["ended"] > began["started"] + 1000


def test_a_cancel_after_a_fast_forward_ends_the_request(slow):
    """While its code runs, which no fast-forward shortens."""
    system = built({"a": SLOW.replace("0.05", "3")}, "n > a.n", output="a")
    path = f"/api/labs/{latest_lab(slow)}/requests/{send(slow, system).json()['id']}"
    slow.post(f"{path}/fast-forward", json={})
    assert slow.post(f"{path}/cancel", json={}).json()["state"] == "cancelled"


def test_a_page_that_joins_midway_reads_what_has_happened(watched):
    laptop, phone = watched
    began = start(phone)
    with laptop.stream("GET", f"/api/labs/{latest_lab(laptop)}/changes") as stream:
        first = next(told(stream))
    assert first["id"] == began["id"] and first["clock"] >= began["clock"]


def test_a_running_request_says_how_far_its_clock_runs(slow):
    first = send(slow, CHAIN).json()
    assert 0 <= first["clock"] <= first["clock_until"] == 1
    assert [(each["source"], each["arrives"]) for each in first["deliveries"]] == [("n", 1)]


def test_another_user_neither_changes_nor_watches_a_request(lab, database):
    mine = run(lab, SINGLE)
    root = f"/api/labs/{latest_lab(lab)}"
    other = browsing(database, OTHER)
    for act in ("cancel", "fast-forward"):
        assert other.post(f"{root}/requests/{mine['id']}/{act}", json={}).status_code == 404
    assert other.get(f"{root}/changes").status_code == 404


def test_a_refused_system_leaves_no_record(lab, database):
    assert send(lab, built({"add": ADD}, "add > add.n", output="add")).status_code == 422
    assert (counted(database, lab_requests), counted(database, lab_revisions)) == (0, 1)


@pytest.mark.parametrize(
    "code", ["def run(n):\n    return 'é' * n\n", "def run(n):\n    return ['é' * n]\n"]
)
def test_a_long_output_is_cut_in_the_record_and_whole_for_the_next_worker(lab, code):
    size = "def run(v):\n    return len(v if isinstance(v, str) else v[0])\n"
    system = built({"a": code, "b": size}, "n > a.n", "a > b.v", output="b")
    sent = run(lab, system, n=OUTPUT_KEPT)

    first, second = sent["traces"]
    assert first["cut_from"] >= 2 * OUTPUT_KEPT
    assert OUTPUT_KEPT - 2 < len(first["output"].encode()) <= OUTPUT_KEPT
    assert second["inputs"] == {"v": first["output"]} and second["cut_inputs"] == ["v"]
    assert sent["output"] == OUTPUT_KEPT
    assert latest(lab).json() == sent


def test_values_read_back_as_the_worker_returned_them(lab):
    """The order of an object's fields, a null character and a null."""
    code = "def run(n):\n    return {'z': 'x\\0y', 'a': None, 'm': 1.0}\n"
    none = "def run(v):\n    return None\n"
    sent = run(lab, built({"a": code, "b": none}, "n > a.n", "a > b.v", output="b"))

    assert json.dumps(sent["traces"][0]["output"]) == json.dumps({"z": "x\0y", "a": None, "m": 1.0})
    assert (sent["output"], sent["error"], sent["state"]) == (None, None, "finished")


def test_an_error_with_a_null_character_is_recorded(lab):
    code = "def run(n):\n    raise ValueError('x\\0y')\n"

    assert "x\\0y" in run(lab, built({"a": code}, "n > a.n", output="a"))["error"]


def test_inputs_over_the_limit_are_refused_before_a_worker_runs(lab, monkeypatch):
    monkeypatch.setattr(running, "startable", None)

    assert send(lab, SINGLE, n="x" * running.INPUTS_BYTES).status_code == 422


@pytest.mark.parametrize("text", ["NaN", "{"])
def test_an_input_json_cannot_hold_is_refused(lab, text):
    lab_id = laid(lab, SINGLE)
    lab.put(f"/api/labs/{lab_id}/inputs/n", json={"text": text, "version": 1})

    assert sent(lab).status_code == 422


def test_an_operation_reads_back_by_its_own_revision(lab, database):
    """`api/lab.md`: a worker edited while a request runs leaves it with two."""
    run(lab, CHAIN, "c1")
    edited = CHAIN.model_copy(update={"workers": CHAIN.workers | {"b": ADD}})
    run(lab, edited, "c2")
    with database.begin() as conn:
        conn.execute(text("ALTER TABLE lab_operations DISABLE TRIGGER completed_once"))
        conn.execute(
            text(
                "UPDATE lab_operations SET revision_id = (SELECT id FROM lab_revisions"
                " WHERE revision = :first) WHERE worker = 'a'"
            ),
            {"first": CHAIN.revision},
        )
        conn.execute(text("ALTER TABLE lab_operations ENABLE TRIGGER completed_once"))
    mixed = latest(lab).json()

    assert [each["revision"] for each in mixed["traces"]] == [CHAIN.revision, edited.revision]
    assert mixed["system"]["workers"]["b"] == ADD


@pytest.mark.parametrize("table", ["lab_requests", "lab_operations"])
def test_a_row_that_has_ended_is_changed_no_more(lab, database, table):
    run(lab, SINGLE)
    for statement in (f"UPDATE {table} SET ended = ended + 1", f"DELETE FROM {table}"):
        with (
            pytest.raises(ProgrammingError, match=f"{table} is completed once"),
            database.begin() as conn,
        ):
            conn.execute(text(statement))


def test_a_lab_is_its_owner_s_alone(lab, database):
    """Another user reads none of it, and may mint the same id."""
    mine = run(lab, SINGLE)
    with practising(database, OTHER) as other:
        assert latest(other).json() is None
        theirs = run(other, CHAIN)
    assert theirs["id"] != mine["id"]
    assert latest(lab).json() == mine


def test_each_lab_keeps_its_own_history(lab, database):
    """One id may name a request in each, and neither lab reads the other's."""
    first, first_id = run(lab, SINGLE), current(lab)["id"]
    second_id = "l2"
    with database.begin() as conn:
        conn.execute(
            insert(labs).values(
                id=second_id, created_at=func.now(), user_id=USER, scenario="s", output="b"
            )
        )
        filled(conn, second_id, CHAIN, {"n": 3}, taken(CHAIN))
    path = f"/api/labs/{second_id}/requests"
    assert lab.get(f"{path}/latest").json() is None

    shown = versions(lab.get(f"/api/labs/{second_id}").json())
    lab.post(path, json={"client_id": "c1", "versions": shown})
    second = ended(lab, second_id)
    assert second["output"] == 8 and second["id"] != first["id"]
    assert lab.get(f"{path}/latest").json() == second
    assert lab.get(f"/api/labs/{first_id}/requests/latest").json() == first


def test_the_lab_joins_the_export_and_the_erasure(lab, database):
    run(lab, CHAIN)
    with practising(database, OTHER) as other:
        kept = run(other, CHAIN)

    read = whole_log(database, USER)
    (_, revision), (request,) = read.lab_revisions, read.lab_requests
    assert [each.name for each in revision.workers] == list(CHAIN.workers)
    assert [each.worker for each in request.operations] == ["a", "b"]
    assert [[each.name for each in one.inputs] for one in read.labs] == [["n"]]

    left = erased(database, USER)
    assert {name: rows for name, rows in left.items() if name.startswith("lab_")} == {
        "lab_check_cases": 0, "lab_checks": 0,
        "lab_deliveries": 3, "lab_values": 3, "lab_model_calls": 0,
        "lab_operations": 2, "lab_requests": 1,
        "lab_revision_connections": 5, "lab_revision_parts": 7,
        "lab_revision_workers": 4, "lab_revisions": 2,
        "lab_connections": 2, "lab_inputs": 1,
        "lab_worker_revision_inputs": 6, "lab_worker_revisions": 4,
        "lab_workers": 2, "lab_parts": 3,
    }  # fmt: skip
    assert latest(lab).json() is None
    assert latest(browsing(database, OTHER)).json() == kept


def test_an_account_is_erased_while_its_request_runs(slow, database):
    send(slow, CHAIN)
    assert erased(database, USER)["lab_requests"] == 1
    deadline = time.monotonic() + 5
    while slow.app.state.lab_runs._live and time.monotonic() < deadline:
        time.sleep(0.05)
    assert not slow.app.state.lab_runs._live
    assert counted(database, lab_requests) == 0


def test_a_revision_names_an_output_among_its_workers(lab, database):
    """Checked as the transaction commits, since the revision comes first."""
    run(lab, SINGLE)
    columns = "id, created_at, lab_id, revision, output"
    row = "SELECT 'other', now(), lab_id, 'r', 'missing' FROM lab_revisions LIMIT 1"
    with pytest.raises(IntegrityError, match="lab_revisions_output_fkey"), database.begin() as conn:
        conn.execute(text(f"INSERT INTO lab_revisions ({columns}) {row}"))


def test_a_send_whose_connection_dropped_is_recorded(database, serve, monkeypatch):
    begin = LabSteps.begin

    def slow(*given):
        time.sleep(1)
        return begin(*given)

    monkeypatch.setattr(LabSteps, "begin", slow)
    named(database, USER)
    client = httpx.Client(
        base_url=serve(create_app(database, features=["lab"])),
        cookies={SESSION_COOKIE: opened(database, USER)},
    )
    held = LabStore(database).created(USER, scenario(SINGLE), "c1")
    assert held is not None
    lab_id, shown = held.id, versions(held.model_dump())
    with client:
        with pytest.raises(httpx.ReadTimeout):
            client.post(
                f"/api/labs/{lab_id}/requests",
                json={"client_id": "c1", "versions": shown},
                timeout=0.4,
            )
        deadline = time.monotonic() + 10
        while (kept := latest(client).json() or {}).get(
            "state"
        ) != "finished" and time.monotonic() < deadline:
            time.sleep(0.05)
    assert kept["output"] == 4

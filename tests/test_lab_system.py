import sys
from collections.abc import Callable
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from helpers import browsing
from pydantic import JsonValue
from sqlalchemy import delete, update

from climb.broker import create_app
from climb.broker.container import LAB_ENTRY
from climb.lab import system
from climb.lab.current import LabStore, filled
from climb.lab.starter import STARTER, Starter
from climb.lab.system import InvalidSystem, System, operation_order, run_request
from climb.lab.table import lab_connections, lab_inputs, lab_workers, labs

USER = "u-4f9c2a"
ADD = "def add(n, by=1):\n    return n + by\n"
DOUBLE = "def double(n):\n    return n * 2\n"
PAIR = "def pair(left, right):\n    return [left, right]\n"
FAILS = "def fail(n):\n    raise KeyError(n)\n"


def built(workers: dict[str, str], *connections: str, output: str, inputs: str = "n") -> System:
    """A system, each connection written `source > worker.input`."""
    ends = [each.replace(" > ", ".").split(".") for each in connections]
    return System.model_validate(
        {
            "inputs": inputs.split(),
            "workers": workers,
            "connections": [
                {"source": source, "worker": worker, "input": name} for source, worker, name in ends
            ],
            "output": output,
        }
    )


SINGLE = built({"add": ADD}, "n > add.n", output="add")
CHAIN = built({"b": DOUBLE, "a": ADD}, "n > a.n", "a > b.n", output="b")
BRANCHES = built(
    {"join": PAIR, "a": ADD, "b": DOUBLE},
    "n > a.n", "n > b.n", "a > join.left", "b > join.right",
    output="join",
)  # fmt: skip


def sent(client: TestClient, client_id: str = "c1"):
    """A request through the lab as the page that just loaded it shows it."""
    lab = client.get("/api/lab").json()
    versions = {
        of: {each["name"]: each["version"] for each in lab[of]} for of in ("workers", "inputs")
    }
    body = {"client_id": client_id, "versions": versions}
    return client.post(f"/api/labs/{lab['id']}/requests", json=body)


def laid(client: TestClient, system: System, **inputs: JsonValue) -> str:
    """The user's lab, its parts replaced by this system and these inputs."""
    root, user_id = client.app.state.root, client.get("/api/me").json()["user_id"]
    lab_id = LabStore(root).opened(user_id).id
    with root.begin() as conn:
        for table in (lab_connections, lab_inputs, lab_workers):
            conn.execute(delete(table).where(table.c.lab_id == lab_id))
        conn.execute(update(labs).where(labs.c.id == lab_id).values(output=system.output))
        filled(conn, lab_id, Starter(system=system, inputs=inputs or {"n": 3}))
    return lab_id


def send(client: TestClient, system: System, client_id: str = "c1", **inputs: JsonValue):
    laid(client, system, **inputs)
    return sent(client, client_id)


@pytest.fixture(scope="module", params=["direct", "through the broker"])
def broker(request: pytest.FixtureRequest, serve: Callable[[FastAPI], str]) -> str | None:
    """No broker, or one whose container is a local subprocess."""
    if request.param == "direct":
        return None
    return serve(
        create_app(
            clear=lambda: None,
            pull=lambda: None,
            stop=lambda _: None,
            lab_spawn=lambda _: [sys.executable, "-c", LAB_ENTRY],
        )
    )


@pytest.mark.parametrize(
    ("asked", "output", "operations"),
    [
        (SINGLE, 4, [("add", {"n": 3}, 4)]),
        (CHAIN, 8, [("a", {"n": 3}, 4), ("b", {"n": 4}, 8)]),
        (
            BRANCHES,
            [4, 6],
            [("a", {"n": 3}, 4), ("b", {"n": 3}, 6), ("join", {"left": 4, "right": 6}, [4, 6])],
        ),
    ],
    ids=["single", "chain", "branches"],
)
async def test_a_request_answers_its_output_and_a_trace_per_operation(
    asked: System,
    output: JsonValue,
    operations: list[tuple[str, dict[str, Any], Any]],
    broker: str | None,
):
    done = await run_request(asked, {"n": 3}, broker=broker)
    assert (done.output, done.error, done.revision) == (output, None, asked.revision)
    assert [(each.worker, each.inputs, each.output) for each in done.traces] == operations
    for each in done.traces:
        assert each.revision == asked.revision and each.error is None
        assert each.simulated_seconds is not None


async def test_a_failing_worker_ends_the_request_with_its_error(broker: str | None):
    asked = built({"a": ADD, "b": FAILS, "c": DOUBLE}, "n > a.n", "a > b.n", "b > c.n", output="c")
    done = await run_request(asked, {"n": 3}, broker=broker)
    assert done.output is None and "KeyError: 4" in (done.error or "")
    assert [each.worker for each in done.traces] == ["a", "b"]
    assert [each.error for each in done.traces] == [None, done.error]


async def test_a_millisecond_of_work_is_a_simulated_second():
    nap = "import time\n\n\ndef nap(n):\n    time.sleep(n)\n"
    done = await run_request(built({"nap": nap}, "n > nap.n", output="nap"), {"n": 0.05})
    took = done.traces[0].simulated_seconds
    assert took is not None and 50 <= took < 1000


async def test_a_worker_keeps_nothing_between_requests():
    counts = "_seen = []\n\n\ndef count(n):\n    _seen.append(n)\n    return len(_seen)\n"
    asked = built({"count": counts}, "n > count.n", output="count")
    assert [(await run_request(asked, {"n": 0})).output for _ in range(2)] == [1, 1]


@pytest.mark.parametrize(
    ("asked", "said"),
    [
        (built({"a": ADD}, "m > a.n", output="a"), "starts at m, which is not in the system"),
        (built({"a": ADD}, "n > a.n", "n > b.n", output="a"), "ends at b, which is not a worker"),
        (built({"a": ADD}, "n > a.n", "n > a.n", output="a"), "a has two connections to its input"),
        (built({"a": ADD}, "n > a.n", output="n"), "output comes from n, which is not a worker"),
        (built({"n": ADD}, "n > n.n", output="n"), "n names two things"),
        (built({"a": ADD}, "n > a.n", output="a", inputs="n n"), "n names two things"),
        (built({"a": ADD}, "a > a.n", output="a"), "form a loop: a → a."),
        (built({"a": ADD, "b": ADD}, "a > b.n", "b > a.n", output="a"), "form a loop: "),
    ],
)
async def test_a_misdescribed_system_is_refused_before_a_sandbox_starts(
    asked: System, said: str, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(system, "opened", None)
    with pytest.raises(InvalidSystem, match=said):
        await run_request(asked, {"n": 1})


@pytest.mark.parametrize(
    ("asked", "said"),
    [
        (built({"a": ADD, "b": PAIR}, "n > a.n", "a > b.left", output="b"), "input right"),
        (built({"a": ADD}, "n > a.n", "n > a.to", output="a"), "a's input to, which its code"),
        (built({"a": ADD, "b": "x = 1\n"}, "n > a.n", output="a"), "b did not load: .*has none"),
    ],
)
async def test_connections_a_worker_s_code_does_not_fit_are_refused_before_any_operation(
    asked: System, said: str, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr("climb.lab.session.Session.run", None)
    with pytest.raises(InvalidSystem, match=said):
        await run_request(asked, {"n": 1})


@pytest.mark.parametrize(
    ("inputs", "said"), [({}, "gives no n"), ({"n": 1, "m": 2}, "has no input m")]
)
async def test_a_request_gives_the_system_s_inputs_and_no_other(inputs: dict[str, Any], said: str):
    with pytest.raises(InvalidSystem, match=said):
        await run_request(SINGLE, inputs)


def test_a_revision_names_what_the_system_is_and_not_how_it_is_listed():
    listed = BRANCHES.model_copy(
        update={
            "workers": dict(reversed(BRANCHES.workers.items())),
            "connections": BRANCHES.connections[::-1],
        }
    )
    assert listed.revision == BRANCHES.revision
    assert operation_order(listed) == operation_order(BRANCHES)
    edited = [
        BRANCHES.model_copy(update={"output": "a"}),
        BRANCHES.model_copy(update={"connections": BRANCHES.connections[1:]}),
        BRANCHES.model_copy(update={"workers": BRANCHES.workers | {"a": DOUBLE}}),
    ]
    assert len({each.revision for each in [BRANCHES, *edited]}) == 4


def test_the_route_answers_the_run_or_why_the_system_was_refused(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    client = browsing(database, USER, features=["lab"])

    ran = send(client, CHAIN)
    assert ran.status_code == 200 and ran.json()["output"] == 8

    unread = built({"add": ADD}, "n > add.n", output="add", inputs="n m")
    refused = send(client, unread.model_copy(update={"connections": []}), "c2", n=1, m=2)
    assert (refused.status_code, refused.json()) == (
        422, {"detail": "add has no connection to its input n."}
    )  # fmt: skip


def test_a_sandbox_that_does_not_answer_is_no_worker_s_error(database, monkeypatch):
    monkeypatch.setenv("CLIMB_BROKER", "http://127.0.0.1:9")
    client = browsing(database, USER, features=["lab"])

    failed = send(client, SINGLE)
    assert failed.status_code == 503
    assert "127.0.0.1" not in failed.text


def test_the_starter_answers_its_own_sample_request(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    client = browsing(database, USER, features=["lab"])
    ran = sent(client)
    assert ran.status_code == 200 and ran.json()["output"] == "The maximum pressure is 6 bar."


async def test_an_edit_to_the_starter_s_splitter_alone_makes_every_answer_right():
    """The starter is right about the first section alone, whatever is asked."""
    by_section = (
        "def split(report):\n"
        "    return ['#' + part for part in report.split('#') if part.strip()]\n"
    )
    given = STARTER.system
    edited = given.model_copy(update={"workers": given.workers | {"splitter": by_section}})
    pressures = {"north": 6, "south": 4, "east": 9, "west": 5}

    async def right(asked: System) -> list[str]:
        found = []
        for name, bar in pressures.items():
            question = f"What is the maximum pressure at pump station {name}?"
            done = await run_request(asked, STARTER.inputs | {"question": question})
            if f"{bar} bar" in str(done.output):
                found.append(name)
        return found

    assert await right(given) == ["north"]
    assert await right(edited) == list(pressures)

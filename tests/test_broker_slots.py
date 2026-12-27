import sys
from collections.abc import Callable, Iterator
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient
from starlette.testclient import WebSocketTestSession

from climb.broker import create_app, relay
from climb.broker.container import Finished

RUN = {"code": "def solve(n):\n    return n * 2\n", "args": [[1]], "cap_ms": 3000}
RETURNED = b'{"outcome": "returned", "value": "2", "elapsed_ms": 0}\n'

# asks for a model's reply, then waits for it
ASKS = """
import sys
sys.stdin.readline()
print("call", flush=True)
sys.stdin.readline()
"""

type Broker = Callable[..., TestClient]


class Containers:
    def __init__(self) -> None:
        self.started: list[str] = []
        self.stopped: list[str] = []

    def spawn(self, name: str) -> list[str]:
        self.started.append(name)
        return [sys.executable, "-c", ASKS]


@pytest.fixture
def containers() -> Containers:
    return Containers()


@pytest.fixture
def broker(containers: Containers) -> Iterator[Broker]:
    """A broker refusing a run that waited the given seconds, with one lab slot
    unless more are given."""
    clients: list[TestClient] = []

    def started(wait_seconds: float, lab_slots: int = 1) -> TestClient:
        app = create_app(
            execute=lambda *_: Finished("exited", 0, RETURNED, b""),
            stop=containers.stopped.append,
            clear=lambda: None,
            pull=lambda: None,
            wait_seconds=wait_seconds,
            ai_spawn=containers.spawn,
            lab_spawn=containers.spawn,
            lab_slots=lab_slots,
        )
        clients.append(TestClient(app).__enter__())
        return clients[-1]

    yield started
    for client in clients:
        client.__exit__(None, None, None)


@contextmanager
def lab_run(client: TestClient, route: str = "/lab-run") -> Iterator[WebSocketTestSession]:
    # leaving the block cancels the route, which a real server never does, so
    # a test of a caller leaving closes the session inside the block
    with client.websocket_connect(route) as session:
        session.send_text("{}")
        yield session


def test_a_submission_runs_while_a_lab_run_waits_for_a_model(broker: Broker):
    client = broker(0.2)
    with lab_run(client) as lab:
        assert lab.receive_json() == {"line": "call"}
        assert client.post("/run", json=RUN).status_code == 200


def test_an_ai_run_waits_for_the_submission_slot_and_not_the_lab_s(broker: Broker):
    """An AI run is graded, so it runs beside no submission."""
    client = broker(0.2)
    with lab_run(client) as lab, lab_run(client, "/ai-run") as graded:
        assert lab.receive_json() == {"line": "call"}
        assert graded.receive_json() == {"line": "call"}
        assert client.post("/run", json=RUN).status_code == 503


def test_lab_runs_wait_side_by_side_until_every_slot_is_taken(
    broker: Broker, containers: Containers
):
    client = broker(0.2, lab_slots=2)
    with lab_run(client) as first, lab_run(client) as second:
        for each in (first, second):
            assert each.receive_json() == {"line": "call"}
        with lab_run(client) as third:
            assert "refused" in third.receive_json()
        assert len(containers.started) == 2
        first.close()
        with lab_run(client) as later:
            assert later.receive_json() == {"line": "call"}


def test_a_caller_leaving_mid_reply_frees_the_lab_slot(broker: Broker, containers: Containers):
    """The driver waits for the reply in silence, so nothing it writes would
    show that the caller has gone."""
    client = broker(5)
    with lab_run(client) as first:
        assert first.receive_json() == {"line": "call"}
        first.close()
        with lab_run(client) as second:
            assert second.receive_json() == {"line": "call"}
            assert containers.stopped == containers.started[:1]


def test_a_caller_leaving_the_queue_starts_no_container(broker: Broker, containers: Containers):
    client = broker(5)
    with lab_run(client) as first, lab_run(client) as waiting:
        assert first.receive_json() == {"line": "call"}
        waiting.close()
        first.close()
        with lab_run(client) as last:
            assert last.receive_json() == {"line": "call"}
            assert len(containers.started) == 2


def test_an_expired_lab_run_frees_the_slot(broker: Broker, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(relay, "LAB_SECONDS", 1)
    client = broker(5)
    with lab_run(client) as first:
        assert first.receive_json() == {"line": "call"}
        assert first.receive_json()["how"] == "expired"
        with lab_run(client) as second:
            assert second.receive_json() == {"line": "call"}


@pytest.mark.parametrize("route", ["/lab-run", "/ai-run"])
def test_a_cancelled_run_leaves_no_container(broker: Broker, containers: Containers, route: str):
    """A broker shutting down cancels its routes, and nothing else would stop
    the container before the next start."""
    client = broker(5)
    with lab_run(client, route) as run:
        assert run.receive_json() == {"line": "call"}
    assert containers.stopped == containers.started

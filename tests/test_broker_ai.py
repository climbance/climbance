import sys
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest
from climb_harness import grade, launch_locally, load_task
from climb_harness.task import AITask
from fastapi.testclient import TestClient
from starlette.testclient import WebSocketTestSession

from climb.broker import create_app, relay
from climb.broker.container import DRIVER
from climb.runner.ai import Socket, through_broker

TASK = Path(__file__).parent.parent / "packages/harness/tests/retrieval/task.json"

# ranks the documents by how near each text's length is to the query's, asked
# of the gateway alone
NEAREST = """
import gateway

lengths = {}


def index(documents, seed):
    for d, (n,) in zip(documents, gateway.embed([d["text"] for d in documents])):
        lengths[d["id"]] = n


def retrieve(query, k):
    ((n,),) = gateway.embed([query])
    return sorted(lengths, key=lambda i: (abs(lengths[i] - n), i))[:k]
"""


class Lengths:
    def __init__(self) -> None:
        self.embedded: list[str] = []

    def embed(self, texts: list[str]) -> list[list[float]]:
        self.embedded += texts
        return [[float(len(text))] for text in texts]

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return [0.0] * len(documents)

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return sum(len(query.split()) + len(d.split()) for d in documents)


class Session:
    def __init__(self, session: WebSocketTestSession) -> None:
        self.session = session

    def send(self, message: str) -> None:
        self.session.send_text(message)

    def recv(self) -> str:
        return self.session.receive_text()


@pytest.fixture
def stopped() -> list[str]:
    return []


@pytest.fixture
def broker(stopped: list[str]) -> Iterator[TestClient]:
    """The broker, relaying to the driver in a local subprocess."""
    app = create_app(
        clear=lambda: None,
        pull=lambda: None,
        stop=stopped.append,
        ai_spawn=lambda _: [sys.executable, "-c", DRIVER],
    )
    with TestClient(app) as client:
        yield client


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(TASK)


def relayed(client: TestClient):
    @contextmanager
    def connect(url: str) -> Iterator[Socket]:
        with client.websocket_connect("/ai-run") as session:
            yield Session(session)

    return through_broker("http://broker", connect)


def test_a_relayed_grading_reaches_the_model(broker, task):
    """Each call the driver makes crosses the broker and is answered here."""
    models = Lengths()
    graded = grade(task, NEAREST, "visible", launch=relayed(broker), models=models)
    assert graded.error is None
    assert {c.input for c in task.cases_in("visible")} <= set(models.embedded)


def test_a_relayed_grading_equals_a_local_one(broker, task):
    """The relay changes no byte the harness reads."""
    through = grade(task, NEAREST, launch=relayed(broker), models=Lengths())
    assert through == grade(task, NEAREST, launch=launch_locally, models=Lengths())


def test_a_grading_past_the_deadline_is_stopped(broker, task, stopped, monkeypatch):
    """A driver that never answers is killed, its container stopped by name."""
    monkeypatch.setattr(relay, "AI_SECONDS", 1)
    code = "import time\n\ndef index(documents, seed):\n    time.sleep(30)\n"
    graded = grade(task, code, "visible", launch=relayed(broker), models=Lengths())
    assert "expired" in (graded.error or "")
    assert len(stopped) == 1


def test_a_driver_reply_past_the_line_limit_stops_the_run(broker, task, stopped, monkeypatch):
    monkeypatch.setattr(relay, "AI_LINE", 16)
    graded = grade(task, NEAREST, "visible", launch=relayed(broker), models=Lengths())
    assert "overflowed" in (graded.error or "")
    assert len(stopped) == 1

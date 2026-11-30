import threading
from pathlib import Path

import pytest
from climb_harness import AITask, Gateway, grade, load_task
from climb_harness.serve import RemoteModels, server

HERE = Path(__file__).parent / "retrieval"

# ranks each document by the words it shares with the query, through the
# gateway alone: the component holds no model of its own
EMBEDDING = """
import gateway

vectors = {}


def index(documents, seed):
    print("indexing", len(documents))
    ids = [d["id"] for d in documents]
    for i, vector in zip(ids, gateway.embed([d["text"] for d in documents])):
        vectors[i] = vector


def retrieve(query, k):
    (asked,) = gateway.embed([query])
    print("asked", query)
    score = {i: sum(a * b for a, b in zip(asked, v)) for i, v in vectors.items()}
    return sorted(score, key=lambda i: (-score[i], i))[:k]
"""


class Words:
    """A model whose vector marks each vocabulary word a text holds."""

    def __init__(self, task: AITask) -> None:
        texts = [d["text"] for d in task.documents]
        self.vocabulary = sorted({w for t in texts for w in self.words(t)})
        self.embedded: list[str] = []

    @staticmethod
    def words(text: str) -> set[str]:
        return {w[:5] for w in text.lower().replace("?", " ").replace(".", " ").split()}

    def embed(self, texts: list[str]) -> list[list[float]]:
        self.embedded += texts
        return [[float(w in self.words(t)) for w in self.vocabulary] for t in texts]

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return [float(len(self.words(query) & self.words(d))) for d in documents]

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return sum(len(query.split()) + len(d.split()) for d in documents)


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def test_a_component_reaches_the_model_through_the_gateway(task):
    """Every text the component embeds is answered by the gateway's models."""
    models = Words(task)
    graded = grade(task, EMBEDDING, "visible", models=models)
    assert graded.error is None
    assert graded.cases is not None and all(c.error is None for c in graded.cases)
    hidden = {c.input for c in task.cases_in("visible")}
    assert hidden <= set(models.embedded)


def test_a_component_s_prints_leave_the_channel_intact(task):
    """The component prints on every call, and every case is still answered."""
    graded = grade(task, EMBEDDING, "visible", models=Words(task))
    assert graded.cases is not None and len(graded.cases) == len(task.cases_in("visible"))


def test_a_grading_with_no_model_refuses_every_call(task):
    """With no model served, the component's first call raises `Refused`."""
    graded = grade(task, EMBEDDING, "visible")
    assert graded.score == 0.0
    assert "Refused" in (graded.error or "")


def test_the_component_cannot_read_the_gateway_s_answers(task):
    """The driver keeps the run's standard input from the component."""
    code = "import sys\nassert sys.stdin.read() == ''\n" + EMBEDDING
    assert grade(task, code, "visible", models=Words(task)).error is None


@pytest.mark.parametrize(
    "call",
    [
        {"op": "generate", "prompt": "hi"},
        {"op": "embed", "texts": "one string"},
        {"op": "embed", "texts": [1, 2]},
        {"op": "rerank", "query": "q"},
        "embed",
    ],
)
def test_a_call_outside_the_two_shapes_is_refused(call):
    """The gateway answers `embed` and `rerank` alone, each well formed."""
    reply = Gateway(Words.__new__(Words)).answer(call)
    assert set(reply) == {"refused"}


def test_models_served_over_http_answer_as_they_do_in_process(task):
    """Models over HTTP grade a component as the same models in process do."""
    models = Words(task)
    served = server(models, 0)
    threading.Thread(target=served.serve_forever, daemon=True).start()
    try:
        remote = RemoteModels(f"http://127.0.0.1:{served.server_address[1]}")
        assert grade(task, EMBEDDING, "visible", models=remote) == grade(
            task, EMBEDDING, "visible", models=models
        )
    finally:
        served.shutdown()
        served.server_close()

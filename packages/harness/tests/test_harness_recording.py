from pathlib import Path

import pytest
from climb_harness import AITask, Gateway, Generated, Recorded, Recording, grade, load_task
from climb_harness.gateway import GENERATE_TOKENS
from climb_harness.grade import launch_locally

HERE = Path(__file__).parent / "retrieval"

# asks the model for each query's document id, twice for the same query: a
# regrade has to answer a repeated request as the first grading did
GENERATING = """
import gateway

ids = []


def index(documents, seed):
    ids.extend(d["id"] for d in documents)


def retrieve(query, k):
    first = gateway.generate(query, system="name a document")
    again = gateway.generate(query, system="name a document")
    return [i for i in (first, again) if i in ids][:k]
"""


class Drifting:
    """A hosted model at temperature zero that still answers a repeated
    request differently: each answer names the next document."""

    def __init__(self, task: AITask) -> None:
        self.ids = [d["id"] for d in task.documents]
        self.requests: list[str] = []

    def __call__(self, request: str) -> Generated:
        self.requests.append(request)
        return Generated(text=self.ids[len(self.requests) % len(self.ids)], tokens=7)


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def recorded_lines(task: AITask, generator: Recorded) -> list[bytes]:
    """Every reply the gateway sent the driver, as bytes."""
    sent: list[bytes] = []
    gateway = Gateway(None, generator)

    def answer(call: object) -> dict[str, object]:
        reply = gateway.answer(call)
        sent.append(repr(reply).encode())
        return reply

    grade(task, GENERATING, "visible", launch=lambda s, _: launch_locally(s, answer))
    return sent


def test_a_regrade_replays_the_recordings_and_calls_no_model(task):
    """The second grading answers every call from the first's recordings, byte
    for byte, and the model is never reached."""
    model = Drifting(task)
    kept: list[Recording] = []
    first = Recorded(model, [], kept.append)
    first_lines = recorded_lines(task, first)
    assert first.live_calls == len(model.requests) == 2 * len(task.cases_in("visible"))
    again = Recorded(Drifting(task), kept, kept.append)
    assert recorded_lines(task, again) == first_lines
    assert again.live_calls == 0
    assert len(kept) == first.live_calls


def test_a_repeated_request_replays_in_the_order_it_was_answered():
    """Two answers to one request come back in the order they were recorded."""
    earlier = [Recording("r", Generated("a", 1)), Recording("r", Generated("b", 1))]
    recorded = Recorded(lambda _: Generated("live", 1), earlier, lambda _: None)
    assert [recorded("r").text for _ in range(3)] == ["a", "b", "live"]


def test_a_request_with_no_recording_is_answered_live_and_recorded():
    kept: list[Recording] = []
    recorded = Recorded(lambda _: Generated("live", 3), [], kept.append)
    assert recorded("new") == Generated("live", 3)
    assert kept == [Recording("new", Generated("live", 3))]


def test_generation_s_tokens_count_toward_the_case_s_cost(task):
    """Each case's cost holds the provider's tokens for its two calls."""
    graded = grade(task, GENERATING, "visible", generator=Recorded(Drifting(task), [], print))
    assert graded.cases is not None and {c.cost for c in graded.cases} == {14}


def test_a_grading_with_no_generator_refuses_generate(task):
    """Each case's first call raises `Refused`, and the case scores zero."""
    graded = grade(task, GENERATING, "visible")
    assert graded.cases is not None
    assert all("no generation model" in (c.error or "") for c in graded.cases)


@pytest.mark.parametrize(
    "call",
    [
        {"op": "generate", "prompt": "q", "system": "", "max_tokens": 0},
        {"op": "generate", "prompt": "q", "system": "", "max_tokens": GENERATE_TOKENS + 1},
        {"op": "generate", "prompt": "q", "system": "", "max_tokens": True},
        {"op": "generate", "prompt": 1, "system": "", "max_tokens": 10},
    ],
)
def test_a_malformed_generate_call_is_refused(call):
    """No such request reaches the model."""
    reached: list[str] = []
    gateway = Gateway(None, lambda r: reached.append(r) or Generated("", 0))
    assert "refused" in gateway.answer(call)
    assert reached == []


def test_a_provider_s_failure_fails_the_grading_rather_than_scoring_it(task):
    """The error propagates out of `grade`, so the engine stores a fault."""

    def failing(_: str) -> Generated:
        raise TimeoutError("the provider timed out")

    with pytest.raises(TimeoutError):
        grade(task, GENERATING, "visible", generator=failing)

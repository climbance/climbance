import threading
from datetime import UTC, datetime, timedelta

import pytest
from climb_harness import grade, launch_locally
from helpers import browsing

from climb.ai_sitting import (
    HIDDEN_GRADINGS,
    LOST_AFTER,
    GradingQueue,
    graded_in_turn,
    graders,
    hidden_used,
    submitted,
)
from climb.ai_sitting import opened as sitting_opened
from climb.ai_tasks import AITaskStore
from climb.ai_tasks.served import harness_task
from climb.log import AISittingStore, whole_log
from climb.log.owned import erased
from climb.schema import AIGrading, AISet, AITask, AITaskCase, Component

USER = "u-4f9c2a"
OTHER = "u-7b1e3d"
NOW = datetime(2026, 11, 29, tzinfo=UTC)

# a component calling no model: it returns the document sharing most words
KEYWORD = """
docs = {}

def index(documents, seed):
    for d in documents:
        docs[d["id"]] = set(d["text"].lower().split())

def retrieve(query, k):
    words = set(query.lower().split())
    return sorted(docs, key=lambda d: (-len(words & docs[d]), d))[:k]
"""
# KEYWORD with a stage doing nothing, and one the answers need
STAGED = """
docs = {}

def index(documents, seed):
    for d in documents:
        docs[d["id"]] = set(d["text"].lower().split())

def rewrite(query):
    return query

def rerank(query, candidates):
    words = set(query.lower().split())
    return sorted(candidates, key=lambda d: (-len(words & docs[d]), d))

def retrieve(query, k):
    return rerank(rewrite(query), sorted(docs))[:k]
"""
NOTHING = "def index(documents, seed):\n    pass\n\ndef retrieve(query, k):\n    return []\n"
CRASHES = "def index(documents, seed):\n    raise RuntimeError('no index')\n"

DOCUMENTS = {
    "d0": "the ferry leaves the north pier at dawn",
    "d1": "the workshop on willow island opens at noon",
    "d2": "footbridge seven closes during the spring tide",
    "d3": "the orchard festival is held in the autumn",
}
CASES = [
    ("ferry north pier", "d0", "typical", AISet.VISIBLE),
    ("willow workshop", "d1", "typical", AISet.VISIBLE),
    ("footbridge seven tide", "d2", "identifier", AISet.HIDDEN),
    ("orchard festival autumn", "d3", "typical", AISet.HIDDEN),
]


def landed(database, token_budget: int | None = None) -> AITask:
    task = AITask(
        id="t-ai-1",
        created_at=NOW,
        kind="retrieval",
        writing_id="w-ai-1",
        setting="Mallowwake is an invented tidal town.",
        interface="retrieval",
        metric="recall_at_k",
        metric_params={"k": 1},
        interface_params={"k": 1},
        bar=0.9,
        floors={"typical": 0.9, "identifier": 0.9},
        documents=DOCUMENTS,
        seed=7,
        visible_share=0.5,
        reference_code=KEYWORD,
        baseline_code=NOTHING,
        models={},
        token_budget=token_budget,
    )
    cases = [
        AITaskCase(
            id=f"c{n}", ai_task_id=task.id, position=n, input=q, expected=[key], slice=s, set=which
        )
        for n, (q, key, s, which) in enumerate(CASES)
    ]
    reference = AIGrading(
        id="g-ref",
        created_at=NOW,
        ai_task_id=task.id,
        component=Component.REFERENCE,
        set=AISet.HIDDEN,
        run=0,
        score=1.0,
        slice_scores={"identifier": 1.0, "typical": 1.0},
        under_floor=[],
        passed=True,
    )
    AITaskStore(database).land(task, cases, [reference])
    return task


class NoModels:
    def embed(self, texts: list[str]) -> list[list[float]]:
        raise AssertionError("the components here call no model")

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        raise AssertionError("the components here call no model")

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return sum(len(query.split()) + len(d.split()) for d in documents)


@pytest.fixture
def client(database):
    landed(database)
    browser = browsing(database, USER)
    # the harness's own launch, with no model: the components above call none
    browser.app.state.ai_grader = lambda task, code, which, generator: grade(
        task, code, which.value, generator=generator
    )
    return browser


def opened(client) -> dict:
    return client.post("/api/ai-tasks/t-ai-1/sittings").json()


def attempted(client, sitting_id: str, code: str, which: str):
    return client.post(f"/api/ai-sittings/{sitting_id}/attempts", json={"code": code, "set": which})


def test_no_response_carries_a_hidden_case(client):
    """The served task counts the hidden set per slice, and names none of its
    inputs or expected answers."""
    view = opened(client)

    text = client.get(f"/api/ai-sittings/{view['sitting']['id']}").text + str(view)
    for query, _, _, which in CASES:
        assert (query in text) == (which is AISet.VISIBLE)
    assert view["task"]["hidden_counts"] == {"identifier": 1, "typical": 1}
    assert [c["id"] for c in view["task"]["visible"]] == ["c0", "c1"]


def test_opening_the_task_again_reaches_the_open_sitting(client):
    """A reload reads the same sitting, and spends no grading."""
    assert opened(client)["sitting"]["id"] == opened(client)["sitting"]["id"]


def test_a_visible_run_reports_each_case(client):
    sitting_id = opened(client)["sitting"]["id"]

    assert attempted(client, sitting_id, KEYWORD, "visible").status_code == 202

    (graded,) = client.get(f"/api/ai-sittings/{sitting_id}").json()["attempts"]
    assert graded["grading"]["score"] == 1.0
    assert [c["case_id"] for c in graded["grading"]["cases"]] == ["c0", "c1"]


def test_a_hidden_grading_names_the_slices_under_their_floors_and_no_case(client):
    sitting_id = opened(client)["sitting"]["id"]

    attempted(client, sitting_id, NOTHING, "hidden")

    view = client.get(f"/api/ai-sittings/{sitting_id}").json()
    (graded,) = view["attempts"]
    assert graded["grading"]["under_floor"] == ["identifier", "typical"]
    assert graded["grading"]["cases"] is None
    assert view["hidden_left"] == HIDDEN_GRADINGS - 1


def test_a_hidden_grading_names_each_stage_that_did_not_earn_its_place(client):
    """`rewrite` changes no answer, and without `rerank` the score falls."""
    client.app.state.ai_grader = graders(launch_locally, NoModels())
    sitting_id = opened(client)["sitting"]["id"]

    attempted(client, sitting_id, STAGED, "hidden")

    (graded,) = client.get(f"/api/ai-sittings/{sitting_id}").json()["attempts"]
    stages = {a["stage"]: a for a in graded["grading"]["ablations"]}
    assert graded["grading"]["score"] == 1.0
    assert {name: a["earned"] for name, a in stages.items()} == {"rewrite": False, "rerank": True}


def test_a_visible_grading_runs_no_ablation(client):
    """The visible set runs without limit, so it is graded once."""
    client.app.state.ai_grader = graders(launch_locally, NoModels())
    sitting_id = opened(client)["sitting"]["id"]

    attempted(client, sitting_id, STAGED, "visible")

    (graded,) = client.get(f"/api/ai-sittings/{sitting_id}").json()["attempts"]
    assert graded["grading"]["ablations"] == []


def test_a_component_that_crashes_is_graded_and_counts(client):
    """The component's own failure is a score of zero, not a fault."""
    sitting_id = opened(client)["sitting"]["id"]

    attempted(client, sitting_id, CRASHES, "hidden")

    view = client.get(f"/api/ai-sittings/{sitting_id}").json()
    assert "no index" in view["attempts"][0]["grading"]["error"]
    assert view["hidden_left"] == HIDDEN_GRADINGS - 1


def test_a_fault_spends_no_hidden_grading(client):
    """A run that answered nothing says nothing about the component."""

    def down(task, code, which, generator):
        raise ConnectionError("the model server is down")

    client.app.state.ai_grader = down
    sitting_id = opened(client)["sitting"]["id"]

    attempted(client, sitting_id, KEYWORD, "hidden")

    view = client.get(f"/api/ai-sittings/{sitting_id}").json()
    assert "model server" in view["attempts"][0]["grading"]["fault"]
    assert view["hidden_left"] == HIDDEN_GRADINGS


def test_the_last_hidden_grading_ends_the_sitting_and_shows_the_reference(client):
    sitting_id = opened(client)["sitting"]["id"]
    for _ in range(HIDDEN_GRADINGS):
        attempted(client, sitting_id, NOTHING, "hidden")

    view = client.get(f"/api/ai-sittings/{sitting_id}").json()
    assert view["sitting"]["ended_at"] is not None
    assert view["reference"]["slice_scores"] == {"identifier": 1.0, "typical": 1.0}
    assert attempted(client, sitting_id, KEYWORD, "hidden").status_code == 409
    assert opened(client)["sitting"]["id"] != sitting_id


def test_the_reference_is_withheld_while_the_sitting_runs(client):
    view = opened(client)

    assert view["reference"] is None
    assert "reference_code" not in str(view) and "baseline_code" not in str(view)


def test_a_submission_waits_for_the_grading_before_it(client, database):
    """One grading at a time per sitting: a second is refused while one runs."""
    sitting_id = opened(client)["sitting"]["id"]
    client.app.state.ai_grader = None
    store = AISittingStore(database)
    submitted(store, sitting_id, KEYWORD, AISet.VISIBLE, user_id=USER, now=datetime.now(UTC))
    client.app.state.ai_grader = lambda task, code, which, generator: grade(
        task, code, which.value, generator=generator
    )

    assert attempted(client, sitting_id, KEYWORD, "visible").status_code == 409


def test_a_grading_lost_with_its_process_stops_blocking(database):
    """An attempt the restart left ungraded neither blocks nor counts."""
    task = landed(database)
    store = AISittingStore(database)
    one = sitting_opened(store, task, user_id=USER, now=NOW)
    submitted(store, one.id, KEYWORD, AISet.HIDDEN, user_id=USER, now=NOW)
    later = NOW + LOST_AFTER + timedelta(seconds=1)

    submitted(store, one.id, KEYWORD, AISet.HIDDEN, user_id=USER, now=later)
    attempts = store.attempts(USER, one.id)
    assert hidden_used(attempts, store.gradings(USER, one.id), later) == 1


def test_a_grading_queued_past_the_lost_bound_is_not_graded(database):
    """The sitting already read it as lost and took the next submission, so a
    late grading would spend a hidden grading the page said was free."""
    task = landed(database)
    store = AISittingStore(database)
    one = sitting_opened(store, task, user_id=USER, now=NOW)
    attempt = submitted(store, one.id, KEYWORD, AISet.HIDDEN, user_id=USER, now=NOW)
    harnessed = harness_task(task, AITaskStore(database).cases(task.id))

    def never(*_):
        raise AssertionError("a lost attempt was graded")

    late = graded_in_turn(store, harnessed, attempt, never, lambda: NOW + LOST_AFTER)

    assert late is None and store.gradings(USER, one.id) == []


def test_the_gradings_run_in_turn_on_a_thread_of_their_own():
    """`api/README.md`, Routes that wait: a grading holds no thread of the
    server's pool, and the broker admits one run at a time anyway."""
    queue, ran, done = GradingQueue(), [], threading.Event()
    for n in range(3):
        queue.submit(lambda n=n: ran.append((n, threading.current_thread().name)))
    queue.submit(done.set)

    assert done.wait(5)
    assert ran == [(0, "grading"), (1, "grading"), (2, "grading")]


def test_another_user_s_sitting_reads_as_absent(client, database):
    sitting_id = opened(client)["sitting"]["id"]

    other = browsing(database, OTHER)
    assert other.get(f"/api/ai-sittings/{sitting_id}").status_code == 404


def test_no_model_server_refuses_the_submission(client):
    sitting_id = opened(client)["sitting"]["id"]
    client.app.state.ai_grader = None

    assert attempted(client, sitting_id, KEYWORD, "visible").status_code == 503


def test_the_listing_counts_the_open_sitting_s_attempts(client):
    """A sitting only opened holds no attempt, so the overview never calls the
    task unfinished on a page view alone."""
    sitting_id = opened(client)["sitting"]["id"]
    (listed,) = client.get("/api/ai-tasks").json()
    assert listed["open_sitting_id"] == sitting_id and listed["open_attempts"] == 0

    attempted(client, sitting_id, KEYWORD, "visible")
    (listed,) = client.get("/api/ai-tasks").json()
    assert listed["open_attempts"] == 1 and listed["bar"] == 0.9


def test_the_listing_reads_the_best_hidden_score(client):
    sitting_id = opened(client)["sitting"]["id"]
    attempted(client, sitting_id, KEYWORD, "hidden")

    (listed,) = client.get("/api/ai-tasks").json()
    assert listed["best_hidden"] == 1.0 and listed["passed"] is True
    assert listed["open_sitting_id"] == sitting_id


def test_the_log_exports_and_erases_the_ai_sittings(client, database):
    sitting_id = opened(client)["sitting"]["id"]
    attempted(client, sitting_id, KEYWORD, "visible")

    log = whole_log(database, USER)
    assert [s.id for s in log.ai_sittings] == [sitting_id]
    assert len(log.ai_attempts) == len(log.ai_attempt_gradings) == 1

    counted = erased(database, USER)
    assert counted["ai_sittings"] == counted["ai_attempts"] == 1
    assert whole_log(database, USER).ai_attempts == []

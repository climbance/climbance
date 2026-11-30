from datetime import UTC, datetime

import pytest
from climb_harness import grade
from helpers import browsing
from test_ai_task_plant import SKIPS_D2
from test_api_ai_decisions import measure
from test_api_ai_sittings import KEYWORD, USER, landed

from climb.ai_tasks import AITaskStore
from climb.schema import AITaskVariant


def plant(database) -> None:
    AITaskStore(database).planted(
        AITaskVariant(
            id="v1",
            created_at=datetime(2026, 11, 30, tzinfo=UTC),
            ai_task_id="t-ai-1",
            name="skips_d2",
            slice="identifier",
            code=SKIPS_D2,
            clean_code=KEYWORD,
            score=0.5,
            slice_scores={"identifier": 0.0, "typical": 1.0},
            clean_score=1.0,
            clean_slice_scores={"identifier": 1.0, "typical": 1.0},
        )
    )


@pytest.fixture
def client(database):
    landed(database)
    plant(database)
    browser = browsing(database, USER)
    browser.app.state.ai_grader = lambda task, code, which, generator: grade(
        task, code, which.value, generator=generator
    )
    return browser


def fixing(client) -> dict:
    return client.post("/api/ai-tasks/t-ai-1/sittings?variant=v1").json()


def hidden(client, sitting_id: str, code: str):
    return client.post(
        f"/api/ai-sittings/{sitting_id}/attempts", json={"code": code, "set": "hidden"}
    )


def test_the_listing_offers_the_build_and_each_fix(client):
    listed = client.get("/api/ai-tasks").json()
    assert [(t["id"], t["variant_id"]) for t in listed] == [("t-ai-1", None), ("t-ai-1", "v1")]


def test_a_fix_starts_from_the_planted_code(client):
    """The learner is handed the faulty system, and never its clean form."""
    view = fixing(client)
    assert view["sitting"]["ai_task_variant_id"] == "v1"
    assert view["task"]["starter"] == SKIPS_D2
    assert KEYWORD not in str(view)


def test_a_fix_and_a_build_are_separate_sittings(client):
    """A learner may hold one open sitting on each."""
    built = client.post("/api/ai-tasks/t-ai-1/sittings").json()
    fixed = fixing(client)
    assert built["sitting"]["id"] != fixed["sitting"]["id"]
    assert fixing(client)["sitting"]["id"] == fixed["sitting"]["id"]
    assert built["fault"] is None


def test_the_fault_s_slice_is_named_after_a_hidden_grading(client):
    """Named before, it would tell the learner where to look."""
    view = fixing(client)
    assert view["fault"] == {"slice": None, "score": None, "slice_score": None}

    assert hidden(client, view["sitting"]["id"], KEYWORD).status_code == 202
    after = client.get(f"/api/ai-sittings/{view['sitting']['id']}").json()

    assert after["fault"] == {"slice": "identifier", "score": 0.5, "slice_score": 0.0}
    (graded,) = after["attempts"]
    assert graded["grading"]["passed"] and graded["grading"]["slice_scores"]["identifier"] == 1.0


def test_the_listing_reads_a_fix_s_score_apart_from_the_build(client):
    hidden(client, fixing(client)["sitting"]["id"], KEYWORD)
    listed = {t["variant_id"]: t for t in client.get("/api/ai-tasks").json()}
    assert listed["v1"]["best_hidden"] == 1.0 and listed["v1"]["passed"]
    assert listed[None]["best_hidden"] is None


def test_a_fix_asks_no_design_decision(client, database):
    """The learner did not choose the working component's stages, so the
    hidden grading waits for nothing."""
    measure(database)
    view = fixing(client)
    assert view["decision"] is None
    assert hidden(client, view["sitting"]["id"], KEYWORD).status_code == 202


def test_an_unknown_variant_is_absent(client):
    assert client.post("/api/ai-tasks/t-ai-1/sittings?variant=v9").status_code == 404

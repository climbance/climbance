from datetime import UTC, datetime

import pytest
from climb_harness import grade
from helpers import browsing
from test_api_ai_sittings import KEYWORD, NOTHING, USER, landed

from climb.ai_tasks import AITaskStore
from climb.log import whole_log
from climb.log.owned import erased
from climb.schema import AIDecisionMeasure

ANSWER = {
    "keep": True,
    "kept_score": 0.9,
    "removed_score": 0.8,
    "kept_cost": 21,
    "removed_cost": 1,
}


def measure(database, *, kept_wins: bool = False) -> None:
    AITaskStore(database).measured(
        AIDecisionMeasure(
            id="m1",
            created_at=datetime(2026, 11, 29, tzinfo=UTC),
            ai_task_id="t-ai-1",
            stage="rerank",
            kept_score=0.94,
            removed_score=0.976,
            kept_cost=21.0,
            removed_cost=1.0,
            score_low=-0.004,
            score_high=0.076,
            kept_wins=kept_wins,
        )
    )


@pytest.fixture
def client(database):
    landed(database)
    browser = browsing(database, USER)
    browser.app.state.ai_grader = lambda task, code, which, generator: grade(
        task, code, which.value, generator=generator
    )
    return browser


def opened(client) -> dict:
    return client.post("/api/ai-tasks/t-ai-1/sittings").json()


def decided(client, sitting_id: str, answer: dict | None = None):
    return client.post(f"/api/ai-sittings/{sitting_id}/decision", json=answer or ANSWER)


def hidden(client, sitting_id: str, code: str = NOTHING):
    return client.post(
        f"/api/ai-sittings/{sitting_id}/attempts", json={"code": code, "set": "hidden"}
    )


def test_a_task_with_no_key_offers_no_decision(client):
    """A decision without a measured winner would have no key."""
    view = opened(client)
    assert view["decision"] is None
    assert decided(client, view["sitting"]["id"]).status_code == 409


def test_a_hidden_grading_waits_for_the_decision(client, database):
    """The ablation of a hidden grading would show whether the stage pays."""
    measure(database)
    sitting_id = opened(client)["sitting"]["id"]

    assert hidden(client, sitting_id).status_code == 409
    assert decided(client, sitting_id).status_code == 200
    assert hidden(client, sitting_id).status_code == 202


def test_the_decision_is_taken_once(client, database):
    measure(database)
    sitting_id = opened(client)["sitting"]["id"]
    decided(client, sitting_id)

    assert decided(client, sitting_id, {**ANSWER, "keep": False}).status_code == 409


def test_the_winner_is_withheld_until_the_sitting_ends(client, database):
    """While the sitting runs the learner sees the answer, and no measure."""
    measure(database)
    sitting_id = opened(client)["sitting"]["id"]

    view = decided(client, sitting_id).json()
    assert view["decision"]["answer"]["keep"] is True
    assert view["decision"]["measure"] is None

    ended = client.post(f"/api/ai-sittings/{sitting_id}/end").json()
    assert ended["decision"]["measure"]["kept_wins"] is False
    assert ended["decision"]["measure"]["removed_score"] == 0.976


def test_a_prediction_outside_its_range_is_refused(client, database):
    """A score is a share of cases, and a design sends at least one input."""
    measure(database)
    sitting_id = opened(client)["sitting"]["id"]

    assert decided(client, sitting_id, {**ANSWER, "kept_score": 1.2}).status_code == 422
    assert decided(client, sitting_id, {**ANSWER, "removed_cost": 0}).status_code == 422


def test_the_decision_is_exported_and_erased_with_the_log(client, database):
    measure(database)
    sitting_id = opened(client)["sitting"]["id"]
    decided(client, sitting_id)
    hidden(client, sitting_id, KEYWORD)

    assert [d.keep for d in whole_log(database, USER).ai_decisions] == [True]
    assert erased(database, USER)["ai_decisions"] == 1

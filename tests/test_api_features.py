import pytest
from helpers import browsing, seed_problem

from climb.api.context import Feature, features_named

USER = "u-4f9c2a"
ASSISTED = {"assistance": "assisted"}
# one route of each feature, and the assisted sitting's mint on a shared route
GATED = [
    ("GET", "/api/judging/next", None),
    ("GET", "/api/filling/next", None),
    ("GET", "/api/ai-tasks", None),
    ("GET", "/api/sittings/s1/assistant", None),
    ("POST", "/api/problems/p1/sittings", ASSISTED),
]


@pytest.mark.parametrize(("method", "path", "body"), GATED)
def test_a_feature_that_is_off_answers_as_a_route_the_api_lacks(database, method, path, body):
    """A user reaching the route by hand learns nothing about the feature."""
    client = browsing(database, USER, features=())

    assert client.request(method, path, json=body).status_code == 404


@pytest.mark.parametrize(("method", "path", "body"), GATED)
def test_the_author_reaches_a_feature_that_is_off(database, method, path, body):
    """The author checks a feature on the deployed engine before naming it."""
    seed_problem(database, id="p1", techniques=["greedy"])
    client = browsing(database, USER, features=())
    client.app.state.hosted_author = USER

    answered = client.request(method, path, json=body)

    # past the gate: a refusal names the missing record or the missing model
    assert answered.json() != {"detail": "Not Found"}


def test_a_named_feature_answers_every_user(database):
    client = browsing(database, USER, features=[Feature.AI_TASKS])

    assert client.get("/api/ai-tasks").json() == []
    assert client.get("/api/judging/next").status_code == 404


def test_a_sitting_with_no_assistant_is_minted_with_the_assistant_off(database):
    """The gate is on the assistance, and the route serves other sittings."""
    seed_problem(database, id="p1", techniques=["greedy"])
    client = browsing(database, USER, features=())

    assert client.post("/api/problems/p1/sittings", json={}).status_code == 200


def test_the_setting_names_features_by_comma():
    assert features_named(None) == frozenset()
    assert features_named("judging, ai-tasks") == {Feature.JUDGING, Feature.AI_TASKS}


def test_a_mistyped_feature_fails_the_start():
    """A name left out unsaid would leave its feature off with no error."""
    with pytest.raises(ValueError, match="ai-task"):
        features_named("judging,ai-task")

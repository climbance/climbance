import pytest
from fastapi.testclient import TestClient
from helpers import browsing, seed_problem

from climb.api import create_app
from climb.api.context import Feature, features_named

USER = "u-4f9c2a"
ASSISTED = {"assistance": "assisted"}
# one route of each feature, and the assisted sitting's mint on a shared route
GATED = [
    ("GET", "/api/sittings/s1/assistant", None),
    ("POST", "/api/problems/p1/sittings", ASSISTED),
    ("GET", "/api/lab/scenarios", None),
    ("GET", "/api/labs", None),
    ("POST", "/api/labs", {}),
    ("GET", "/api/labs/l1", None),
    ("POST", "/api/labs/l1/requests", {}),
    ("GET", "/api/labs/l1/requests/latest", None),
    ("PUT", "/api/labs/l1/workers/a", {}),
    ("GET", "/api/labs/l1/workers/a/revisions", None),
    ("PUT", "/api/labs/l1/inputs/a", {}),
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
    client = browsing(database, USER, features=[Feature.ASSISTANT])

    assert client.get("/api/sittings/s1/assistant").json() != {"detail": "Not Found"}


def test_the_account_names_the_features_answering_the_user(database):
    """The pages hide the link to a feature the account does not name."""
    learner = browsing(database, USER, features=())
    assert learner.get("/api/me").json()["features"] == []

    learner.app.state.hosted_author = USER
    assert learner.get("/api/me").json()["features"] == ["assistant", "lab"]


def test_the_lab_answers_no_request_without_a_session(database):
    anonymous = TestClient(create_app(database, features=[Feature.LAB]))

    assert anonymous.get("/api/labs").status_code == 401


def test_a_sitting_with_no_assistant_is_minted_with_the_assistant_off(database):
    """The gate is on the assistance, and the route serves other sittings."""
    seed_problem(database, id="p1", techniques=["greedy"])
    client = browsing(database, USER, features=())

    assert client.post("/api/problems/p1/sittings", json={}).status_code == 200


def test_the_setting_names_features_by_comma():
    assert features_named(None) == frozenset()
    assert features_named(" assistant ,") == {Feature.ASSISTANT}


def test_a_mistyped_feature_fails_the_start():
    """A name left out unsaid would leave its feature off with no error."""
    with pytest.raises(ValueError, match="assistnt"):
        features_named("assistnt")

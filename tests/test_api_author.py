import pytest
from fastapi.testclient import TestClient
from helpers import authoring, browsing
from test_seed_knowledge import authored, with_concepts

from climb.api import create_app
from climb.knowledge import read_module, seed_module
from climb.log import Provider, signed_in
from climb.storage import Database

USER = "u-4f9c2a"


def every_call() -> list[tuple[str, str]]:
    # the schema lists every route included in it, and an author route is never
    # left out of it. A path parameter is filled with a value no record holds,
    # since the guard answers first
    paths = create_app(Database()).openapi()["paths"]
    return [
        (method.upper(), path.replace("{", "").replace("}", ""))
        for path, operations in paths.items()
        if path.startswith("/api/author")
        for method in operations
    ]


def test_the_author_area_has_a_route_to_guard():
    """The walk below would pass on an empty list."""
    assert ("GET", "/api/author") in every_call()


@pytest.mark.parametrize(("method", "path"), every_call())
def test_a_learner_reaches_no_author_route(database, method, path):
    """Every route under `/api/author/`, those added later included."""
    learner = authoring(database, USER)

    assert learner.request(method, path).status_code == 403


@pytest.mark.parametrize(("method", "path"), every_call())
def test_no_author_route_answers_without_a_session(database, method, path):
    assert TestClient(create_app(database)).request(method, path).status_code == 401


def hosted(database, *, pinned: bool) -> TestClient:
    user_id = signed_in(database, Provider.GOOGLE, "google-7", "author@example.com")
    client = browsing(database, user_id, base_url="http://203.0.113.7")
    client.app.state.hosted_author = user_id if pinned else None
    return client


@pytest.mark.parametrize(("method", "path"), every_call())
def test_the_hosted_engine_answers_the_pinned_author(database, method, path):
    """Every route accepts the signed-in user named by `CLIMB_AUTHOR_ID`."""
    author = hosted(database, pinned=True)

    assert author.request(method, path).status_code != 403
    assert author.get("/api/me").json()["author"]


@pytest.mark.parametrize(("method", "path"), every_call())
def test_no_author_route_opens_off_loopback_without_the_pin(database, method, path):
    author = hosted(database, pinned=False)

    assert author.request(method, path).status_code == 403
    assert not author.get("/api/me").json()["author"]


def test_a_different_signed_in_user_cannot_use_the_hosted_author_area(database):
    client = hosted(database, pinned=False)
    client.app.state.hosted_author = signed_in(
        database, Provider.GOOGLE, "google-8", "other@example.com"
    )

    assert client.get("/api/author").status_code == 403
    assert not client.get("/api/me").json()["author"]


def test_the_dev_user_is_no_author_off_loopback(database):
    """The dev login's user is the author on this machine alone."""
    client = browsing(database, "local", base_url="http://203.0.113.7")
    client.app.state.dev_user = "local"

    assert client.get("/api/author").status_code == 403


def test_the_pinned_user_can_open_the_author_area_on_loopback(database):
    user_id = signed_in(database, Provider.GOOGLE, "google-7", "author@example.com")
    author = authoring(database, user_id)
    author.app.state.hosted_author = user_id

    assert author.get("/api/author").status_code == 200
    assert author.get("/api/me").json()["author"]


def test_the_dev_login_is_the_author(database):
    client = authoring(database, "local")
    client.app.state.dev_user = "local"

    assert client.get("/api/author").status_code == 200
    assert client.get("/api/me").json()["author"]


def test_the_generation_page_reads_an_empty_store(database):
    """Every figure answers on a store no run has written to."""
    client = authoring(database, "local")
    client.app.state.dev_user = "local"

    read = client.get("/api/author/generation").json()

    assert (read["writings"], read["landed"], read["spend_per_landed"]) == (0, 0, None)
    assert read["stops"] == [] and read["drafts"] == []


def test_the_concept_route_reads_one_concept(database, tmp_path):
    """The hosted engine holds no `content/` to read a concept from."""
    base = with_concepts(authored(tmp_path), "list-mutable")
    seed_module(read_module(base), root=database)
    client = authoring(database, "local")
    client.app.state.dev_user = "local"

    read = client.get("/api/author/concepts/python/list-mutable").json()

    assert read["claim"] == "A list is mutated through its references."
    assert client.get("/api/author/concepts/algo/list-mutable").status_code == 404

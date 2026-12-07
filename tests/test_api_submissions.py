import pytest
from helpers import PROVENANCE, browsing, seed_problem

from climb.cases import CaseLog
from climb.mint import case

USER = "u-4f9c2a"
OTHER = "u-9e1d7b"
DOUBLE = "def solve(n):\n    return n * 2\n"
WRONG = "def solve(n):\n    return n\n"


@pytest.fixture
def root(database):
    seed_problem(database, id="p1", techniques=["greedy"])
    for n in (0, 3, 5):
        CaseLog(database).append(case("p1", [n], 2 * n, provenance=PROVENANCE))
    return database


@pytest.fixture
def client(root):
    return browsing(root, USER)


def submit(client, code: str) -> dict:
    sitting = client.post("/api/problems/p1/sittings").json()["sitting"]["id"]
    return client.post(f"/api/sittings/{sitting}/submissions", json={"code": code}).json()


def test_the_list_holds_every_submission_newest_first(client):
    """Each row carries the verdict, the cases passed and the first failing
    case's outcome, across every sitting on the problem."""
    submit(client, WRONG)
    submit(client, DOUBLE)

    rows = client.get("/api/problems/p1/submissions").json()

    assert [(one["solved"], one["passed"], one["cases"], one["outcome"]) for one in rows] == [
        (True, 3, 3, None),
        (False, 1, 3, "wrong"),
    ]
    assert not any(one["reviewed"] for one in rows)


def test_a_submission_reads_back_whole(client):
    """The code, the run and the first failing case, with what it returned."""
    attempt = submit(client, WRONG)["attempt"]["id"]

    body = client.get(f"/api/attempts/{attempt}").json()

    assert body["attempt"]["code"] == WRONG
    assert (body["failure"]["args"], body["failure"]["expected"]) == ([3], 6)
    assert body["failure"]["returned"] == 3


def test_a_claimed_submission_reads_as_reviewed(client):
    attempt = submit(client, WRONG)["attempt"]["id"]
    client.post(
        f"/api/attempts/{attempt}/claims", json={"techniques": ["greedy"], "confidence": "sure"}
    )

    (row,) = client.get("/api/problems/p1/submissions").json()

    assert row["reviewed"]


def test_another_user_s_submission_reads_as_missing(client, root):
    attempt = submit(client, WRONG)["attempt"]["id"]

    assert browsing(root, OTHER).get(f"/api/attempts/{attempt}").status_code == 404
    assert browsing(root, OTHER).get("/api/problems/p1/submissions").json() == []

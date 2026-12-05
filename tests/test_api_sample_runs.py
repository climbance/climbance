import pytest
from helpers import PROVENANCE, browsing, seed_problem

from climb.cases import CaseLog
from climb.log import AttemptLog, SampleRunLog, whole_log
from climb.mint import case
from climb.submission import SAMPLES

USER = "u-4f9c2a"
DOUBLE = "def solve(n):\n    return n * 2\n"
TRIPLE = "def solve(n):\n    return n * 3\n"


@pytest.fixture
def root(database):
    seed_problem(database, id="p1", techniques=["greedy"])
    for n in range(SAMPLES + 2):
        CaseLog(database).append(case("p1", [n + 1], 2 * (n + 1), provenance=PROVENANCE))
    return database


@pytest.fixture
def client(root):
    return browsing(root, USER)


@pytest.fixture
def sitting_id(client) -> str:
    return client.post("/api/problems/p1/sittings").json()["sitting"]["id"]


def sampled(client, sitting_id: str, code: str = DOUBLE):
    return client.post(f"/api/sittings/{sitting_id}/sample-runs", json={"code": code})


def test_a_sample_run_shows_each_sample_whole_and_mints_no_attempt(client, sitting_id, root):
    """A run before submitting leaves the verdict, mastery and the rating as
    they were, and is kept in the log for mastery to read later."""
    body = sampled(client, sitting_id, TRIPLE).json()

    assert [(one["args"], one["expected"], one["returned"]) for one in body["samples"]] == [
        ([1], 2, 3),
        ([2], 4, 6),
        ([3], 6, 9),
    ]
    assert AttemptLog(root).attempts() == []
    (kept,) = SampleRunLog(root).for_user(USER)
    assert (kept.id, kept.code, kept.sitting_id) == (body["run"]["id"], TRIPLE, sitting_id)
    assert [one.outcome for one in kept.results] == ["wrong"] * SAMPLES


def test_a_sample_run_shows_a_passed_case_s_value(client, sitting_id):
    """The value a passed case returned is shown beside the expected one."""
    (first, *_) = sampled(client, sitting_id).json()["samples"]

    assert (first["outcome"], first["returned"]) == ("passed", 2)


def test_sample_runs_count_against_the_submission_cap(client, sitting_id):
    """A sample run starts a container as a submission does."""
    codes: list[int] = []
    while len(codes) < 30 and 429 not in codes:
        codes.append(sampled(client, sitting_id).status_code)

    assert codes[0] == 200
    assert codes[-1] == 429
    assert (
        client.post(f"/api/sittings/{sitting_id}/submissions", json={"code": DOUBLE}).status_code
        == 429
    )


def test_an_ended_sitting_takes_no_sample_run(client, sitting_id):
    client.post(f"/api/sittings/{sitting_id}/end")

    assert sampled(client, sitting_id).status_code == 409


def test_the_export_holds_the_sample_runs(client, sitting_id, root):
    sampled(client, sitting_id)

    assert [one.sitting_id for one in whole_log(root, USER).sample_runs] == [sitting_id]

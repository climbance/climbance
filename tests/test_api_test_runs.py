import pytest
from helpers import PROVENANCE, PROVENANCE_FIELDS, T0, browsing, seed_problem

from climb.cases import CaseLog
from climb.log import AttemptLog, TestRunLog, whole_log
from climb.mint import case
from climb.schema import Solution, SolutionRole
from climb.solutions import SolutionLog
from climb.submission import SAMPLES, TEST_RUN_CASES

USER = "u-4f9c2a"
DOUBLE = "def solve(n):\n    return n * 2\n"
TRIPLE = "def solve(n):\n    return n * 3\n"
SAMPLE_ARGS = [[n + 1] for n in range(SAMPLES)]


@pytest.fixture
def root(database):
    seed_problem(database, id="p1", techniques=["greedy"])
    for n in range(SAMPLES + 2):
        CaseLog(database).append(case("p1", [n + 1], 2 * (n + 1), provenance=PROVENANCE))
    SolutionLog(database).append(
        Solution(
            id="p1-reference",
            created_at=T0,
            problem_id="p1",
            role=SolutionRole.REFERENCE,
            code="def solve(n):\n    if n < 0:\n        raise ValueError(n)\n    return n * 2\n",
            **PROVENANCE_FIELDS,
        )
    )
    return database


@pytest.fixture
def client(root):
    return browsing(root, USER)


def ran_on(client, cases, code: str = DOUBLE):
    return client.post("/api/problems/p1/test-runs", json={"code": code, "cases": cases})


def test_the_statement_serves_the_samples_arguments(client):
    assert client.get("/api/problems/p1/statement").json()["samples"] == SAMPLE_ARGS


def test_the_statement_counts_the_cases_a_submission_runs(client):
    """The note beside Submit names the count while the run is under way."""
    assert client.get("/api/problems/p1/statement").json()["cases"] == SAMPLES + 2


def test_a_test_run_shows_each_sample_whole_and_mints_no_attempt(client, root):
    """A run before submitting leaves the verdict, mastery and the rating as
    they were, and is kept in the log for mastery to read later."""
    body = ran_on(client, SAMPLE_ARGS, TRIPLE).json()

    assert [(one["args"], one["expected"], one["returned"]) for one in body["cases"]] == [
        ([1], 2, 3),
        ([2], 4, 6),
        ([3], 6, 9),
    ]
    assert AttemptLog(root).attempts() == []
    (kept,) = TestRunLog(root).for_user(USER)
    assert (kept.id, kept.code, kept.problem_id) == (body["run"]["id"], TRIPLE, "p1")
    assert (kept.sitting_id, kept.timer_id) == (None, None)
    assert [one.outcome for one in kept.cases] == ["wrong"] * SAMPLES
    assert all(one.case_id is not None for one in kept.cases)


def test_an_own_case_is_decided_by_the_reference(client, root):
    """Arguments no sample carries take their expected value from the
    reference solution, and the record keeps them."""
    (own,) = ran_on(client, [[50]], TRIPLE).json()["cases"]

    assert (own["case_id"], own["expected"], own["returned"], own["outcome"]) == (
        None,
        100,
        150,
        "wrong",
    )
    (kept,) = TestRunLog(root).for_user(USER)
    assert (kept.cases[0].args, kept.cases[0].reference) == ([50], "returned")


def test_an_input_the_reference_refuses_is_left_undecided(client, root):
    """The code's value is shown, and nothing is compared with it."""
    (own,) = ran_on(client, [[-1]]).json()["cases"]

    assert (own["reference"], own["outcome"], own["returned"]) == ("crashed", None, -2)
    (kept,) = TestRunLog(root).for_user(USER)
    assert "ValueError" in kept.cases[0].reference_error


def test_an_edited_sample_is_an_own_case(client):
    cases = ran_on(client, [[1], [7]]).json()["cases"]

    assert [(one["case_id"] is None, one["outcome"]) for one in cases] == [
        (False, "passed"),
        (True, "passed"),
    ]


def test_a_test_run_takes_a_bounded_number_of_cases(client):
    assert ran_on(client, [[1]] * (TEST_RUN_CASES + 1)).status_code == 422
    assert ran_on(client, []).status_code == 422


def test_test_runs_are_capped_apart_from_submissions(client):
    """A test run spends none of the submissions' allowance."""
    codes: list[int] = []
    while len(codes) < 30 and 429 not in codes:
        codes.append(ran_on(client, [[1]]).status_code)

    assert codes[0] == 200
    assert codes[-1] == 429
    assert client.post("/api/problems/p1/submissions", json={"code": DOUBLE}).status_code == 200


def test_a_test_run_carries_the_running_timer(client, root):
    """The grouping reads it in the timer's sitting: `api/sitting.md`."""
    timer = client.post("/api/problems/p1/timer").json()["timer"]["id"]
    ran_on(client, [[1]])

    (kept,) = TestRunLog(root).for_user(USER)
    assert kept.timer_id == timer


def test_the_export_holds_the_test_runs(client, root):
    ran_on(client, [[1]])

    assert [one.problem_id for one in whole_log(root, USER).test_runs] == ["p1"]


def test_a_stored_sitting_s_test_run_carries_its_id(client, root):
    """An assisted sitting's run groups with it: `api/sitting.md`."""
    sitting = client.post("/api/problems/p1/sittings").json()["sitting"]["id"]
    sent = client.post(f"/api/sittings/{sitting}/test-runs", json={"code": DOUBLE, "cases": [[1]]})

    assert sent.status_code == 200
    (kept,) = TestRunLog(root).for_user(USER)
    assert (kept.sitting_id, kept.problem_id) == (sitting, "p1")

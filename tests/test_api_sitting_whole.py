import pytest
from helpers import PROVENANCE, browsing, seed_problem
from starlette.concurrency import run_in_threadpool

from climb import submission
from climb.cases import CaseLog
from climb.log import TimerStore
from climb.mint import case
from climb.timer import stop

USER = "u-4f9c2a"
STATEMENT = "Double `n`.\n\n```python\ndef solve(n: int) -> int:\n```"
DOUBLE = "def solve(n):\n    return n * 2\n"
TRIPLE = "def solve(n):\n    return n * 3\n"


@pytest.fixture
def client(database):
    seed_problem(
        database, id="p1", techniques=["greedy", "sorting"], title="Double", statement=STATEMENT
    )
    for args, expected in (([1], 2), ([3], 6)):
        CaseLog(database).append(case("p1", args, expected, provenance=PROVENANCE))
    return browsing(database, USER)


def ok(response):
    assert response.status_code == 200, response.text
    return response.json()


def test_one_sitting_runs_through_the_api_as_the_page_calls_it(client):
    """The page's calls, in the page's order, against one store: a route that
    wrote where the next one does not read fails here, so no step is left for a
    browser to find."""
    # the board offers the technique, and its candidates carry no statement
    board = ok(client.get("/api/board"))
    assert "greedy" in [row["technique"] for row in board["rows"]]
    (candidate,) = ok(client.get("/api/techniques/greedy/candidates"))
    assert (candidate["problem_id"], candidate["title"]) == ("p1", "Double")
    assert "statement" not in candidate

    # opening the picked problem serves it and mints nothing
    served = ok(client.get("/api/problems/p1/statement"))
    assert (served["statement"], served["signature"], served["timer"]) == (
        "Double `n`.",
        "def solve(n: int) -> int:",
        None,
    )
    submissions = "/api/problems/p1/submissions"

    # a wrong answer shows its first failing case whole, then a right one;
    # neither carries a sitting or a timer
    failing = ok(client.post(submissions, json={"code": TRIPLE}))
    assert failing["attempt"]["solved"] is False
    assert (failing["attempt"]["sitting_id"], failing["attempt"]["timer_id"]) == (None, None)
    assert {key: failing["failure"][key] for key in ("args", "expected", "returned")} == {
        "args": [1],
        "expected": 2,
        "returned": 3,
    }
    passing = ok(client.post(submissions, json={"code": DOUBLE}))
    assert passing["attempt"]["solved"] is True and passing["failure"] is None
    assert [one["outcome"] for one in passing["verification"]["results"]] == ["passed", "passed"]

    # both are in the problem's list, newest first, and in the open sitting
    listed = ok(client.get("/api/problems/p1/submissions"))
    assert [one["attempt_id"] for one in listed] == [
        passing["attempt"]["id"],
        failing["attempt"]["id"],
    ]
    assert all(one["current"] for one in listed)

    # each submission's review asks over the problem's own techniques
    read = ok(client.get(f"/api/attempts/{failing['attempt']['id']}"))
    assert read["techniques"] == ["greedy", "sorting"]
    ok(
        client.post(
            f"/api/attempts/{failing['attempt']['id']}/claims",
            json={"declined": True, "confidence": "leaning"},
        )
    )
    ok(
        client.post(
            f"/api/attempts/{passing['attempt']['id']}/claims",
            json={"techniques": ["greedy"], "confidence": "sure"},
        )
    )
    assert ok(client.get(f"/api/attempts/{passing['attempt']['id']}"))["reviewed"] is True

    # the timer is the user's own press: a reload reaches it, pausing and
    # resuming leave it open, and a submission while it runs carries it. A
    # solve stops it at the time to solve
    timer = ok(client.post("/api/problems/p1/timer"))["timer"]
    assert ok(client.get("/api/problems/p1/statement"))["timer"]["id"] == timer["id"]
    assert (
        ok(client.post(f"/api/timers/{timer['id']}/pause"))["timer"]["pauses"][0]["until"] is None
    )
    ok(client.post(f"/api/timers/{timer['id']}/resume"))
    timed = ok(client.post(submissions, json={"code": DOUBLE}))
    assert timed["attempt"]["timer_id"] == timer["id"]
    assert timed["attempt"]["time_to_solve_sec"] is not None
    assert timed["timer"]["stopped_at"] is not None
    assert ok(client.get("/api/problems/p1/statement"))["timer"] is None

    # the board counts what the claims resolved: the decline falls back to the
    # problem's techniques, and the claim names greedy alone; the timed solve
    # is a sitting of its own, unclaimed, so it falls back too
    rows = {row["technique"]: row for row in ok(client.get("/api/board"))["rows"]}
    assert (rows["greedy"]["attempt_count"], rows["greedy"]["solved_count"]) == (3, 2)
    assert (rows["sorting"]["attempt_count"], rows["sorting"]["solved_count"]) == (2, 1)


def test_a_solve_stops_the_timer_at_its_time_to_solve(client):
    """The toolbar's clock then reads the time the solved panel names."""
    timer = ok(client.post("/api/problems/p1/timer"))["timer"]
    failed = ok(client.post("/api/problems/p1/submissions", json={"code": TRIPLE}))
    assert failed["timer"]["stopped_at"] is None

    solved = ok(client.post("/api/problems/p1/submissions", json={"code": DOUBLE}))

    assert solved["timer"]["id"] == timer["id"]
    assert solved["timer"]["stopped_at"] == solved["attempt"]["finished_at"]


def test_a_solve_after_the_timer_stopped_elsewhere_still_lands(client, database, monkeypatch):
    """A timer stopped in another tab while the code ran leaves the solve
    recorded, and the stop stays where the other tab put it."""
    timer = ok(client.post("/api/problems/p1/timer"))["timer"]
    judged = submission.judge_async

    async def stopped_meanwhile(*args, **kwargs):
        await run_in_threadpool(stop, TimerStore(database), timer["id"], user_id=USER)
        return await judged(*args, **kwargs)

    monkeypatch.setattr(submission, "judge_async", stopped_meanwhile)
    solved = ok(client.post("/api/problems/p1/submissions", json={"code": DOUBLE}))

    assert solved["attempt"]["solved"] is True
    assert solved["timer"]["stopped_at"] is not None
    assert solved["timer"]["stopped_at"] != solved["attempt"]["finished_at"]

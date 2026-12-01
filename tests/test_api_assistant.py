import json

from helpers import PROVENANCE, browsing, seed_problem

from climb.calls.transport import Reply
from climb.cases import CaseLog
from climb.mint import case

USER = "assisted-user"
CODE = "def solve(n):\n    return n * 2\n"


def ok(response):
    assert response.status_code == 200, response.text
    return response.json()


def test_assistant_runs_beside_case_judging(database):
    """The assistant and case verdict share one private sitting."""
    seed_problem(
        database,
        id="double",
        techniques=["greedy"],
        statement="Double n.\n\n```python\ndef solve(n: int) -> int:\n```",
    )
    CaseLog(database).append(case("double", [3], 6, provenance=PROVENANCE))
    client = browsing(database, USER)
    requests = []

    def model(**request):
        requests.append(request)
        return Reply(text="Try multiplication.", input_tokens=37_000, output_tokens=10)

    client.app.state.ai_transport = model
    sitting = ok(client.post("/api/problems/double/sittings", json={"assistance": "assisted"}))[
        "sitting"
    ]
    route = f"/api/sittings/{sitting['id']}"
    assert sitting["assistance"] == "assisted"
    body = {"message": "Any hint?", "files": {"solve.py": CODE, "notes.txt": "My notes"}}
    turn = ok(client.post(f"{route}/assistant", json=body))
    assert turn["reply"] == "Try multiplication."
    assert turn["tokens"] == 37_010
    assert ok(client.get(f"{route}/assistant")) == [turn]
    assert requests[0]["max_tokens"] == 2_000
    assert requests[0]["pin"] == "baidu/fp8"
    assert json.loads(requests[0]["content"]) == {
        "statement": "Double n.",
        "signature": "def solve(n: int) -> int:",
        "editor_files": body["files"],
        "earlier_turns": [],
        "message": body["message"],
    }
    large = {**body, "files": {"solve.py": "#" * 2_000}}
    assert client.post(f"{route}/assistant", json=large).status_code == 409
    assert len(requests) == 1
    assert browsing(database, "someone-else").get(f"{route}/assistant").status_code == 404

    custom = ok(client.post(f"{route}/runs", json={"code": CODE, "args": [8]}))
    assert custom == {"outcome": "returned", "value": 16, "error": None}
    assert ok(client.get("/api/account/export"))["attempts"] == []

    wrong = ok(client.post(f"{route}/submissions", json={"code": "def solve(n): return n"}))
    assert wrong["failure"]["expected"] == 6
    solved = ok(client.post(f"{route}/submissions", json={"code": CODE}))
    assert solved["attempt"]["solved"] is True
    assert solved["attempt"]["assistance"] == "assisted"
    assert solved["verification"]["results"][0]["outcome"] == "passed"
    rows = ok(client.get("/api/board"))["rows"]
    greedy = next(row for row in rows if row["technique"] == "greedy")
    assert greedy["solved_count"] == 0
    assert greedy["execution"] is None

    log = ok(client.get("/api/account/export"))
    assert log["assistant_turns"] == [turn]
    assert any(call["id"] == turn["call_id"] and call["user_id"] == USER for call in log["calls"])
    ok(client.post(f"{route}/end"))
    assert client.post(f"{route}/assistant", json=body).status_code == 409

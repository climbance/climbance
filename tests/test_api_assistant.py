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


def test_result_derives_every_suggestion_fate(database):
    """The next submission after insertion fixes the fate."""
    seed_problem(database, id="double", techniques=["greedy"])
    CaseLog(database).append(case("double", [3], 6, provenance=PROVENANCE))
    client = browsing(database, USER)
    reply = (
        "Consider these blocks.\n\n"
        "```python\n# unused\n```\n\n"
        "```python\n# check the scale\n```\n\n"
        "```python\n# original comment\n```\n\n"
        f"```python\n{CODE}```"
    )
    client.app.state.ai_transport = lambda **_: Reply(text=reply)
    sitting = ok(client.post("/api/problems/double/sittings", json={"assistance": "assisted"}))[
        "sitting"
    ]
    route = f"/api/sittings/{sitting['id']}"
    body = {"message": "Any ideas?", "files": {"solve.py": ""}}
    turn = ok(client.post(f"{route}/assistant", json=body))
    suggestions = ok(client.get(f"{route}/suggestions"))
    assert len(suggestions) == 4
    assert all(one["call_id"] == turn["call_id"] and one["fate"] is None for one in suggestions)
    rejected, ran, changed, accepted = suggestions

    def record_insert(one):
        return client.post(f"{route}/suggestions/{one['id']}/insert", json={"path": "solve.py"})

    other = browsing(database, "other")
    insert_url = f"{route}/suggestions/{ran['id']}/insert"
    assert other.post(insert_url, json={"path": "solve.py"}).status_code == 404
    assert other.get(f"{route}/suggestions").status_code == 404
    ok(client.post(f"{route}/submissions", json={"code": CODE}))
    ok(record_insert(ran))
    ok(record_insert(changed))
    ok(client.post(f"{route}/runs", json={"code": CODE, "args": [8]}))
    ok(record_insert(accepted))
    # A later insertion and run are also retained.
    attached = "# check the scale\n# revised comment\n" + CODE
    ok(client.post(f"{route}/submissions", json={"code": attached}))
    ok(record_insert(accepted))
    ok(client.post(f"{route}/runs", json={"code": CODE, "args": [8]}))
    ok(client.post(f"{route}/submissions", json={"code": CODE}))
    ok(client.post(f"{route}/end"))

    by_id = {one["id"]: one["fate"] for one in ok(client.get(f"{route}/suggestions"))}
    assert by_id == {
        rejected["id"]: "rejected",
        ran["id"]: "run",
        changed["id"]: "changed",
        accepted["id"]: "accepted",
    }
    assert record_insert(ran).status_code == 409
    log = ok(client.get("/api/account/export"))
    assert log["assistant_turns"] == [turn]
    assert {one["id"] for one in log["assistant_suggestions"]} == set(by_id)
    assert [one["action"] for one in log["suggestion_events"]] == [
        "inserted",
        "inserted",
        "run",
        "run",
        "inserted",
        "inserted",
        "run",
        "run",
        "run",
    ]
    assert client.request("DELETE", "/api/account", json={"confirm": USER}).status_code == 204
    recreated = browsing(database, USER)
    exported = ok(recreated.get("/api/account/export"))
    for key in ("assistant_turns", "assistant_suggestions", "suggestion_events", "calls"):
        assert exported[key] == []

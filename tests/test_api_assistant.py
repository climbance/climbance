import asyncio
import json
import threading
import time
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import httpx
import pytest
from anyio.to_thread import current_default_thread_limiter
from helpers import PROVENANCE, a_call, browsing, seed_problem
from sqlalchemy import func, insert, select

from climb.api import assistant, create_app
from climb.api.context import SESSION_COOKIE, Feature
from climb.calls import CallLog
from climb.calls.transport import Reply
from climb.cases import CaseLog
from climb.log import SittingStore
from climb.log.assistant.table import assistant_requests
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

    async def model(**request):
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
    active = SittingStore(database).get(sitting["id"])
    assert active.last_active_at > active.started_at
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
    assert greedy["ability"] is None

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
    client.app.state.ai_transport = AsyncMock(return_value=Reply(text=reply))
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


@pytest.mark.parametrize("end", ["reply", "failure", "erase", "cancel"])
async def test_an_assistant_wait_releases_workers_and_serializes_the_account(
    database, end, monkeypatch
):
    """A waiting turn holds only its reservation across API workers."""
    if end == "cancel":
        finish = assistant.finish

        def slow(*args):
            # long enough for a route that does not wait to return first
            time.sleep(0.2)
            return finish(*args)

        monkeypatch.setattr(assistant, "finish", slow)
    entered, resume, cancelled = asyncio.Event(), asyncio.Event(), asyncio.Event()

    async def model(**_):
        entered.set()
        try:
            await resume.wait()
        except asyncio.CancelledError:
            cancelled.set()
            raise
        if end == "failure":
            raise RuntimeError("provider unavailable")
        return Reply(text="Ready.")

    seed_problem(database, id="double", techniques=["greedy"])
    browser = browsing(database, USER)
    browser.app.state.ai_transport = model
    sitting = ok(browser.post("/api/problems/double/sittings", json={"assistance": "assisted"}))
    path = f"/api/sittings/{sitting['sitting']['id']}/assistant"
    body = {"message": "Hint?", "files": {}}
    # A separate app shares only Postgres with the worker waiting for the model.
    worker = create_app(database, ai_transport=model, features=[Feature.ASSISTANT])
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=worker),
        base_url="http://testserver",
        headers={"cookie": f"{SESSION_COOKIE}={browser.cookies[SESSION_COOKIE]}"},
    ) as client:
        first = asyncio.create_task(client.post(path, json=body))
        try:
            await asyncio.wait_for(entered.wait(), timeout=5)
            assert database.engine.pool.checkedout() == 0
            assert current_default_thread_limiter().borrowed_tokens == 0
            overlap = await asyncio.to_thread(browser.post, path, json=body)
            assert overlap.status_code == 409
            assert (await client.get("/api/me")).status_code == 200
            if end == "erase":
                erased = await client.request("DELETE", "/api/account", json={"confirm": USER})
                assert erased.status_code == 204
            elif end == "cancel":
                first.cancel()
                await asyncio.wait_for(cancelled.wait(), timeout=5)
        finally:
            resume.set()
        if end == "cancel":
            with pytest.raises(asyncio.CancelledError):
                await first
        else:
            assert (await first).status_code == {"reply": 200, "failure": 503, "erase": 409}[end]
        if end == "erase":
            assert ok(browsing(database, USER).get("/api/account/export"))["calls"] == []
        else:
            (turn,) = (await client.get(path)).json()
            assert turn["reply"] == ("Ready." if end == "reply" else None)
            assert len((await client.get("/api/account/export")).json()["calls"]) == 1
            assert (await client.post(path, json=body)).status_code == (
                503 if end == "failure" else 200
            )


async def test_a_request_cancelled_at_admission_leaves_no_reservation(database, monkeypatch):
    """Leaving while the turn is being reserved frees the reservation."""
    entered, resume, reserved = threading.Event(), threading.Event(), threading.Event()
    prepare = assistant._prepare

    def held(*args):
        entered.set()
        resume.wait(5)
        try:
            return prepare(*args)
        finally:
            reserved.set()

    monkeypatch.setattr(assistant, "_prepare", held)
    seed_problem(database, id="double", techniques=["greedy"])
    browser = browsing(database, USER)
    model = AsyncMock(return_value=Reply(text="Here."))
    browser.app.state.ai_transport = model
    sitting = ok(browser.post("/api/problems/double/sittings", json={"assistance": "assisted"}))
    path = f"/api/sittings/{sitting['sitting']['id']}/assistant"
    worker = create_app(database, ai_transport=model, features=[Feature.ASSISTANT])
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=worker),
        base_url="http://testserver",
        headers={"cookie": f"{SESSION_COOKIE}={browser.cookies[SESSION_COOKIE]}"},
    ) as client:
        first = asyncio.create_task(client.post(path, json={"message": "Hint?", "files": {}}))
        assert await asyncio.to_thread(entered.wait, 5)
        first.cancel()
        asyncio.get_running_loop().call_later(0.2, resume.set)
        with pytest.raises(asyncio.CancelledError):
            await first
        assert await asyncio.to_thread(reserved.wait, 5)
    model.assert_not_awaited()
    with database.connect() as conn:
        assert conn.execute(select(assistant_requests)).first() is None


def test_reclaiming_an_abandoned_request_still_checks_the_daily_cap(database, monkeypatch):
    """A cap refusal rolls back the reservation before sending."""
    seed_problem(database, id="double", techniques=["greedy"])
    client = browsing(database, USER)
    model = AsyncMock(return_value=Reply(text="Here."))
    client.app.state.ai_transport = model
    sitting = ok(client.post("/api/problems/double/sittings", json={"assistance": "assisted"}))
    path = f"/api/sittings/{sitting['sitting']['id']}/assistant"
    body = {"message": "Help", "files": {}}
    with database.begin() as conn:
        conn.execute(
            insert(assistant_requests).values(
                user_id=USER, request_id="abandoned", expires_at=func.now()
            )
        )
    # another part's call for this user, which the cap does not count
    CallLog(database).append(a_call("c-lab", user_id=USER, created_at=datetime.now(UTC)))
    monkeypatch.setattr("climb.assistant.ASSISTANT_CAPS", ((timedelta(days=1), 1, "a day"),))
    assert client.post(path, json=body).status_code == 200
    refused = client.post(path, json=body)
    assert refused.status_code == 429 and "assistant messages a day is the cap" in refused.text
    model.assert_awaited_once()
    with database.connect() as conn:
        assert conn.execute(select(assistant_requests)).first() is None

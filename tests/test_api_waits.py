import asyncio
import json
import time

import httpx
import pytest
from anyio.to_thread import current_default_thread_limiter
from helpers import PROVENANCE, seed_problem

from climb.api import create_app
from climb.api.context import SESSION_COOKIE
from climb.caps import RUNS_PER_MINUTE
from climb.cases import CaseLog
from climb.log import named, opened
from climb.mint import case
from climb.runner.remote import BROKER

WAITING = 40


class Held:
    """A broker holding every run until released, counting the runs it holds."""

    def __init__(self) -> None:
        self.released = asyncio.Event()
        self.holding = 0

    async def __call__(self, sent: httpx.Request) -> httpx.Response:
        self.holding += 1
        await self.released.wait()
        args = json.loads(sent.content)["args"]
        cases = [
            {"outcome": "returned", "value": json.dumps(one[0] * 2), "elapsed_ms": 1}
            for one in args
        ]
        return httpx.Response(200, json={"cases": cases})


@pytest.fixture
def held(database, monkeypatch) -> Held:
    seed_problem(database, id="p1", techniques=["sorting"])
    CaseLog(database).append(case("p1", [1], 2, provenance=PROVENANCE))
    broker = Held()
    monkeypatch.setenv(BROKER, "http://broker:8001")
    monkeypatch.setattr("climb.runner.remote.TRANSPORT", httpx.MockTransport(broker))
    return broker


def signed(database, user_id: str) -> dict[str, str]:
    named(database, user_id)
    return {"cookie": f"{SESSION_COOKIE}={opened(database, user_id)}"}


async def sitting(client: httpx.AsyncClient, session: dict[str, str]) -> str:
    begun = await client.post("/api/problems/p1/sittings", headers=session)
    return begun.json()["sitting"]["id"]


async def submitted(client: httpx.AsyncClient, session: dict[str, str], sitting_id: str):
    path = f"/api/sittings/{sitting_id}/submissions"
    return await client.post(
        path, json={"code": "def solve(n):\n    return n * 2\n"}, headers=session
    )


async def until(condition, seconds: float = 10) -> None:
    deadline = time.monotonic() + seconds
    while not condition():
        assert time.monotonic() < deadline, "the broker never held the runs"
        await asyncio.sleep(0.01)


def app_client(database) -> httpx.AsyncClient:
    transport = httpx.ASGITransport(app=create_app(database))
    headers = {"content-type": "application/json"}
    return httpx.AsyncClient(transport=transport, base_url="http://testserver", headers=headers)


async def test_a_submission_holds_no_connection_while_the_broker_runs_it(database, held):
    """`api/README.md`, Routes that wait: a connection held across the wait
    would cap the waiting requests at the pool's 15."""
    session = signed(database, "u-4f9c2a")
    async with app_client(database) as client:
        sitting_id = await sitting(client, session)
        sent = asyncio.create_task(submitted(client, session, sitting_id))
        await until(lambda: held.holding == 1)

        checked_out = database.engine.pool.checkedout()
        held.released.set()
        answer = await sent

    assert checked_out == 0
    assert answer.status_code == 200 and answer.json()["attempt"]["solved"]


async def test_the_api_answers_while_forty_submissions_wait_on_the_broker(database, held):
    """A waiting submission holds none of anyio's threads, so `/api/me`
    answers while forty wait, as many as anyio's pool has threads."""
    users = [signed(database, f"u-{n:06x}") for n in range(WAITING)]
    async with app_client(database) as client:
        sittings = [await sitting(client, session) for session in users]
        sent = [
            asyncio.create_task(submitted(client, session, one))
            for session, one in zip(users, sittings, strict=True)
        ]
        await until(lambda: held.holding == WAITING)
        borrowed = current_default_thread_limiter().borrowed_tokens
        me = await asyncio.wait_for(client.get("/api/me", headers=users[0]), timeout=10)
        held.released.set()
        answers = await asyncio.gather(*sent)

    assert borrowed == 0
    assert me.status_code == 200
    assert [one.status_code for one in answers] == [200] * WAITING


async def test_submissions_share_the_cap_while_judging(database, held):
    session = signed(database, "u-4f9c2a")
    async with app_client(database) as client:
        sitting_id = await sitting(client, session)
        pending = [
            asyncio.create_task(submitted(client, session, sitting_id))
            for _ in range(RUNS_PER_MINUTE)
        ]
        try:
            await until(lambda: held.holding == RUNS_PER_MINUTE)
            extra = await asyncio.wait_for(
                client.post(
                    "/api/problems/p1/submissions",
                    headers=session,
                    json={"code": "def solve(n): return n * 2"},
                ),
                timeout=5,
            )
            assert extra.status_code == 429
        finally:
            held.released.set()
            results = await asyncio.gather(*pending)
        assert all(reply.status_code == 200 for reply in results)


async def test_a_pause_while_judging_does_not_change_the_solve_time(database, held):
    session = signed(database, "u-4f9c2a")
    async with app_client(database) as client:
        path = "/api/problems/p1"
        timer = (await client.post(f"{path}/timer", headers=session)).json()["timer"]
        sent = asyncio.create_task(
            client.post(
                f"{path}/submissions", headers=session, json={"code": "def solve(n): return n * 2"}
            )
        )
        try:
            await until(lambda: held.holding == 1)
            paused = await client.post(f"/api/timers/{timer['id']}/pause", headers=session)
            assert paused.status_code == 200
        finally:
            held.released.set()
        result = (await sent).json()
        assert result["attempt"]["solved"]
        assert result["timer"]["stopped_at"] == result["attempt"]["finished_at"]
        assert result["timer"]["pauses"] == []
        assert (await client.get(f"{path}/statement", headers=session)).json()["timer"] is None

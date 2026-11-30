import time

import httpx
import pytest
from corpus_at_scale import built
from helpers import browsing

from climb.api.context import SESSION_COOKIE

# `api/server-load.md`: 33 ms of prod's server work per board load, over 3.2
BUDGET = 0.010
GETS = ("/api/me", "/api/board", "/api/rating", "/api/projection")
SNAPSHOT = "/api/knowledge/snapshot"
SYNC = "/api/knowledge/sync"


async def board_load(client: httpx.AsyncClient, etag: str) -> dict[str, float]:
    spent = {}
    for path in (*GETS, SNAPSHOT, SYNC):
        start = time.perf_counter()
        if path == SYNC:
            answer = await client.post(SYNC, json={"device": "web", "records": []})
        else:
            headers = {"if-none-match": etag} if path == SNAPSHOT else {}
            answer = await client.get(path, headers=headers)
        spent[path] = time.perf_counter() - start
        assert answer.status_code == (304 if path == SNAPSHOT else 200)
    return spent


@pytest.mark.budget
@pytest.mark.xfail(
    strict=True, raises=AssertionError, reason="16 ms by means on 2026-11-30, 9.2 by best runs"
)
async def test_one_board_load_costs_at_most_the_budget(database, tmp_path):
    """A fresh user's board load, every request it sends, on a corpus of
    prod's size: the fastest of three, so a stray pause is not the reading.
    Sent through the ASGI transport, since `TestClient` spent 2.1 ms of CPU
    on a request answered 404, against 0.5 ms here and 0.4 ms in uvicorn."""
    signed = browsing(database, "u-4f9c2a")
    built(database, tmp_path)
    transport = httpx.ASGITransport(app=signed.app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
        cookies={SESSION_COOKIE: signed.cookies[SESSION_COOKIE]},
    ) as client:
        etag = (await client.get(SNAPSHOT)).headers["etag"]
        await board_load(client, etag)
        loads = [await board_load(client, etag) for _ in range(3)]

    spent = min(loads, key=lambda one: sum(one.values()))
    shares = ", ".join(f"{path} {cost * 1000:.1f}" for path, cost in spent.items())
    assert sum(spent.values()) <= BUDGET, f"one board load cost, in ms: {shares}"

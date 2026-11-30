import time

import pytest
from corpus_at_scale import built
from helpers import browsing

# `api/README.md`: 33 ms of prod's server work per board load, over 3.2
BUDGET = 0.010
GETS = ("/api/me", "/api/board", "/api/cards", "/api/pick", "/api/rating", "/api/projection")
SNAPSHOT = "/api/knowledge/snapshot"
SYNC = "/api/knowledge/sync"


def board_load(client, etag: str) -> dict[str, float]:
    spent = {}
    for path in (*GETS, SNAPSHOT, SYNC):
        start = time.perf_counter()
        if path == SYNC:
            answer = client.post(SYNC, json={"device": "web", "records": []})
        else:
            answer = client.get(path, headers={"if-none-match": etag} if path == SNAPSHOT else {})
        spent[path] = time.perf_counter() - start
        assert answer.status_code == (304 if path == SNAPSHOT else 200)
    return spent


@pytest.mark.budget
@pytest.mark.xfail(
    strict=True, raises=AssertionError, reason="views rebuilt per request: cache-corpus-in-process"
)
def test_one_board_load_costs_at_most_the_budget(database, tmp_path):
    """A fresh user's board load, every request it sends, on a corpus of
    prod's size: the fastest of three, so a stray pause is not the reading."""
    built(database, tmp_path)
    client = browsing(database, "u-4f9c2a")
    etag = client.get(SNAPSHOT).headers["etag"]
    board_load(client, etag)

    spent = min((board_load(client, etag) for _ in range(3)), key=lambda one: sum(one.values()))

    shares = ", ".join(f"{path} {cost * 1000:.0f}" for path, cost in spent.items())
    assert sum(spent.values()) <= BUDGET, f"one board load cost, in ms: {shares}"

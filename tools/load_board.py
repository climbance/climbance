"""Load test of the board page against one running API process:
`uv run python tools/load_board.py [--users N] [--seconds S] [--origin URL]`.

Each simulated user is a fresh user with a session opened in DATABASE_URL,
sending the board page's requests one after another, as a warm browser does.
`api/README.md` gives the budget the result is read against.
"""

import argparse
import os
import statistics
import threading
import time
from collections import defaultdict
from collections.abc import Callable
from typing import Any

import httpx
from dotenv import find_dotenv, load_dotenv

from climb.api.context import SESSION_COOKIE
from climb.log import named, opened
from climb.storage import Database

# the requests `web/src/pages/BoardPage.tsx` and the layout around it send
GETS = ("/api/me", "/api/board", "/api/cards", "/api/pick", "/api/rating", "/api/projection")
SNAPSHOT = "/api/knowledge/snapshot"
SYNC = "/api/knowledge/sync"


class Visitor:
    def __init__(self, origin: str, token: str) -> None:
        self.client = httpx.Client(base_url=origin, cookies={SESSION_COOKIE: token}, timeout=120)
        self.etag = ""
        self.cursor: dict[str, int] = {}

    def load(self, spent: dict[str, list[float]]) -> None:
        for path in GETS:
            self._timed(spent, path, lambda p=path: self.client.get(p))
        headers = {"if-none-match": self.etag} if self.etag else {}
        answer = self._timed(spent, SNAPSHOT, lambda: self.client.get(SNAPSHOT, headers=headers))
        self.etag = answer.headers.get("etag", self.etag)
        body: dict[str, Any] = {"device": "web", "records": [], "since": self.cursor}
        answer = self._timed(spent, SYNC, lambda: self.client.post(SYNC, json=body))
        self.cursor = answer.json()["cursor"]

    def _timed(
        self, spent: dict[str, list[float]], path: str, send: Callable[[], httpx.Response]
    ) -> httpx.Response:
        start = time.perf_counter()
        answer = send()
        spent[path].append(time.perf_counter() - start)
        if answer.status_code != 304:
            answer.raise_for_status()
        return answer


def visitors(origin: str, count: int) -> list[Visitor]:
    root = Database(url=os.environ["DATABASE_URL"])
    stamp = time.strftime("%Y%m%d%H%M%S")
    made: list[Visitor] = []
    for n in range(count):
        user_id = f"load-{stamp}-{n}"
        named(root, user_id)
        made.append(Visitor(origin, opened(root, user_id, "tools/load_board.py")))
    return made


def alone(visitor: Visitor, loads: int) -> dict[str, float]:
    """Each request's median, one board load at a time: with nothing queued
    beside a request, its latency is the server's work on it."""
    spent: dict[str, list[float]] = defaultdict(list)
    for _ in range(loads):
        visitor.load(spent)
    return {path: statistics.median(times) for path, times in spent.items()}


def loaded(group: list[Visitor], seconds: float) -> int:
    """How many board loads the users completed together in `seconds`."""
    done = [0] * len(group)
    end = time.monotonic() + seconds

    def run(n: int) -> None:
        while time.monotonic() < end:
            group[n].load(defaultdict(list))
            done[n] += 1

    threads = [threading.Thread(target=run, args=(n,)) for n in range(len(group))]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return sum(done)


def main() -> None:
    load_dotenv(find_dotenv(usecwd=True))
    parser = argparse.ArgumentParser()
    parser.add_argument("--origin", default="http://127.0.0.1:8000")
    parser.add_argument("--users", type=int, default=8)
    parser.add_argument("--seconds", type=float, default=30)
    parser.add_argument("--alone", type=int, default=5, help="loads timed one at a time")
    args = parser.parse_args()

    group = visitors(args.origin, args.users)
    group[0].load(defaultdict(list))
    medians = alone(group[0], args.alone)
    total = sum(medians.values())
    print(f"one board load alone: {total * 1000:.0f} ms")
    for path, median in sorted(medians.items(), key=lambda item: -item[1]):
        print(f"  {path:<26} {median * 1000:7.1f} ms  {median / total:6.1%}")

    for visitor in group[1:]:
        visitor.load(defaultdict(list))
    count = loaded(group, args.seconds)
    print(
        f"{args.users} users for {args.seconds:.0f} s: {count} board loads, "
        f"{count / args.seconds:.2f} a second"
    )


if __name__ == "__main__":
    main()

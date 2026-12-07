"""Answering `generate` from a run's recordings, and recording each call
none answers: `sandbox/README.md`, under Generation's recordings."""

from collections import defaultdict, deque
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from climb_harness.gateway import Generated, Generator


@dataclass(frozen=True)
class Recording:
    request: str
    response: Generated


class Recorded:
    """A `Generator` answering each request from `earlier`, in the order they
    were recorded, and from `live` once they run out. `record` is handed each
    live answer before it is returned."""

    def __init__(
        self,
        live: Generator,
        earlier: Iterable[Recording],
        record: Callable[[Recording], None],
    ) -> None:
        self.live = live
        self.record = record
        # per request: a request sent twice may have had two answers
        self.waiting: defaultdict[str, deque[Generated]] = defaultdict(deque)
        for one in earlier:
            self.waiting[one.request].append(one.response)
        self.live_calls = 0

    def __call__(self, request: str) -> Generated:
        if self.waiting[request]:
            return self.waiting[request].popleft()
        generated = self.live(request)
        self.live_calls += 1
        self.record(Recording(request, generated))
        return generated

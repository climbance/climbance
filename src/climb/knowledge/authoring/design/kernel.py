"""The witness core's clock, its seeded random source and its counters:
docs/architecture/concepts/design-witness.md."""

import heapq
import itertools
import math
import random
from bisect import bisect
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol

OK = "ok"
ERROR = "error"
TIMEOUT = "timeout"


class LittleError(AssertionError):
    """A run whose counters break L = λW: a job lost or answered twice."""


class Dist(Protocol):
    @property
    def mean(self) -> float: ...

    def draw(self, rng: random.Random) -> float: ...


@dataclass(frozen=True)
class Exponential:
    mean: float

    def draw(self, rng: random.Random) -> float:
        return rng.expovariate(1 / self.mean)


@dataclass(frozen=True)
class Fixed:
    mean: float

    def draw(self, rng: random.Random) -> float:
        return self.mean


@dataclass(frozen=True)
class Lognormal:
    """Parameterised by its mean and the sigma of its logarithm."""

    mean: float
    sigma: float

    def draw(self, rng: random.Random) -> float:
        mu = math.log(self.mean) - self.sigma**2 / 2
        return rng.lognormvariate(mu, self.sigma)


class Zipf:
    """Key popularity over `keys` keys: key k is drawn in proportion to
    1 / (k + 1) ** s, so key 0 is the hottest."""

    def __init__(self, keys: int, s: float) -> None:
        if keys < 1 or s < 0:
            raise ValueError(f"Zipf needs keys >= 1 and s >= 0, got {keys} and {s}")
        weights = [1 / (k + 1) ** s for k in range(keys)]
        total = sum(weights)
        self.shares = [w / total for w in weights]
        self._cum = list(itertools.accumulate(self.shares))

    def draw(self, rng: random.Random) -> int:
        return min(bisect(self._cum, rng.random()), len(self._cum) - 1)


class Request:
    __slots__ = ("born", "cost", "key", "stale", "write")

    def __init__(self, key: int, write: bool, born: float) -> None:
        self.key, self.write, self.born = key, write, born
        self.stale = False
        self.cost = 0.0


type Reply = Callable[[str], None]


class Part(Protocol):
    def call(self, req: Request, reply: Reply) -> None: ...


class Tally:
    """A count of jobs in one place, integrated over the measured window, and
    each job's sojourn clipped to it. The two agree exactly when no job is
    lost or answered twice: Little's law over a finite window."""

    def __init__(self, sim: Sim, name: str, size: int = 1) -> None:
        self.sim, self.name, self.size = sim, name, size
        self.n = 0
        self.peak = 0
        self.busy = 0
        self._area = self._busy_area = self._sojourns = 0.0
        self._last = 0.0
        self._jobs: dict[object, float] = {}
        sim.tallies.append(self)

    def _advance(self) -> None:
        if self.sim.measuring:
            dt = self.sim.now - self._last
            self._area += self.n * dt
            self._busy_area += self.busy * dt
        self._last = self.sim.now

    def enter(self, job: object) -> None:
        self._advance()
        self.n += 1
        if self.sim.measuring:
            self.peak = max(self.peak, self.n)
        self._jobs[job] = self.sim.now

    def leave(self, job: object) -> None:
        self._advance()
        if job not in self._jobs:
            raise LittleError(f"{self.name}: a job answered twice, or never counted in")
        self.n -= 1
        came = self._jobs.pop(job)
        if self.sim.measuring:
            self._sojourns += self.sim.now - max(came, self.sim.opened)

    def held(self) -> list[object]:
        return list(self._jobs)

    def working(self, delta: int) -> None:
        self._advance()
        self.busy += delta

    def opened(self) -> None:
        self._last = self.sim.now
        self.peak = self.n

    def closed(self) -> None:
        self._advance()
        now = self.sim.now
        self._sojourns += sum(now - max(came, self.sim.opened) for came in self._jobs.values())
        if not math.isclose(self._area, self._sojourns, rel_tol=1e-9, abs_tol=1e-9):
            raise LittleError(f"{self.name}: L·T {self._area} against Σ sojourns {self._sojourns}")

    def mean(self, span: float) -> float:
        return self._area / span

    def utilisation(self, span: float) -> float:
        return self._busy_area / (self.size * span)


class Sim:
    """Simulated time and a priority queue of events. No thread and no wall
    clock: a run repeats exactly for its seed."""

    def __init__(self, seed: int) -> None:
        self.now = 0.0
        self.rng = random.Random(seed)
        self.tallies: list[Tally] = []
        # every component built on this clock, for the run's report
        self.parts: list[object] = []
        self.measuring = False
        self.opened = self.ended = 0.0
        self._heap: list[tuple[float, int, Callable[[], None]]] = []
        self._seq = itertools.count()
        self._on_open: list[Callable[[], None]] = []

    def at(self, t: float, fn: Callable[[], None]) -> None:
        heapq.heappush(self._heap, (t, next(self._seq), fn))

    def after(self, dt: float, fn: Callable[[], None]) -> None:
        self.at(self.now + dt, fn)

    def on_open(self, fn: Callable[[], None]) -> None:
        """Run `fn` when the warm-up ends: a fault's time counts from there."""
        self._on_open.append(fn)

    def open(self) -> None:
        self.measuring, self.opened = True, self.now
        for tally in self.tallies:
            tally.opened()
        for fn in self._on_open:
            fn()

    def close(self) -> None:
        for tally in self.tallies:
            tally.closed()
        self.measuring, self.ended = False, self.now

    def run(self, until: float = math.inf) -> None:
        heap = self._heap
        while heap and heap[0][0] <= until:
            t, _, fn = heapq.heappop(heap)
            self.now = t
            fn()

    def fault(
        self, at: float, until: float, start: Callable[[], None], end: Callable[[], None]
    ) -> None:
        """A fault from `at` to `until`, counted from the end of the warm-up."""

        def scheduled() -> None:
            self.after(at, start)
            self.after(until, end)

        self.on_open(scheduled)

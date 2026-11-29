"""The load a design is run on, and what one run of it reports:
docs/architecture/concepts/design-witness.md."""

import math
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from types import SimpleNamespace

from climb.knowledge.authoring.design.kernel import (
    ERROR,
    OK,
    TIMEOUT,
    Part,
    Request,
    Sim,
    Tally,
    Zipf,
)
from climb.knowledge.authoring.design.model_server import ModelServer
from climb.knowledge.authoring.design.parts import Broker, Cache, Replicated, Server

SAMPLES = 10


class Client:
    """An open load of `rate` requests a second, or a closed load of `users`
    each waiting a mean `think` seconds between requests. Each request reads
    or, with chance `writes`, writes a key drawn from `keys`. The first
    `warmup` requests are discarded and the next `requests` measured."""

    kind = "Client"

    def __init__(
        self,
        sim: Sim,
        target: Part,
        rate: float | None = None,
        users: int | None = None,
        think: float = 0.0,
        keys: Zipf | None = None,
        writes: float = 0.0,
        requests: int = 2000,
        warmup: int = 500,
    ) -> None:
        if (rate is None) == (users is None):
            raise ValueError("a client has a rate or users, not both")
        if (rate is not None and not rate > 0) or (users is not None and users < 1):
            raise ValueError(f"a client's load must be above 0, got {rate or users}")
        if not 0 <= writes <= 1 or requests < 1 or warmup < 0:
            raise ValueError("writes lies in [0, 1], and requests are counted from 1")
        self.sim, self.target, self.rate, self.users, self.think = sim, target, rate, users, think
        self.keys, self.writes, self.requests, self.warmup = keys, writes, requests, warmup
        self.latencies: list[float] = []
        self.outcomes: Counter[str] = Counter()
        self.costs = 0.0
        self.series: dict[str, list[int]] = {}
        self.issued = 0
        self.tally = Tally(sim, "client")
        self._open: set[Request] = set()

    def start(self) -> None:
        if self.rate is not None:
            self.sim.after(self.sim.rng.expovariate(self.rate), self._arrive)
        else:
            for _ in range(self.users or 0):
                self._issue()

    def _arrive(self) -> None:
        if self._issue():
            assert self.rate is not None
            self.sim.after(self.sim.rng.expovariate(self.rate), self._arrive)

    def _issue(self) -> bool:
        i, sim = self.issued, self.sim
        if i == self.warmup:
            sim.open()
        if i == self.warmup + self.requests:
            if sim.measuring:
                sim.close()
            return False
        self.issued += 1
        if i >= self.warmup and (i - self.warmup) % (self.requests // SAMPLES or 1) == 0:
            for tally in sim.tallies:
                self.series.setdefault(tally.name, []).append(tally.n)
        rng = sim.rng
        key = self.keys.draw(rng) if self.keys else 0
        req = Request(key, self.writes > 0 and rng.random() < self.writes, sim.now)
        measured = i >= self.warmup
        if measured:
            self._open.add(req)
        self.tally.enter(req)
        self.target.call(req, lambda outcome: self._answered(req, outcome, measured))
        return True

    def _answered(self, req: Request, outcome: str, measured: bool) -> None:
        self.tally.leave(req)
        if measured:
            self._open.discard(req)
            self.outcomes[outcome] += 1
            self.costs += req.cost
            if outcome == OK:
                self.latencies.append(self.sim.now - req.born)
        if self.users is not None:
            if self.think:
                self.sim.after(self.sim.rng.expovariate(1 / self.think), lambda: self._next())
            else:
                self._issue()

    def _next(self) -> None:
        self._issue()

    def lost(self) -> int:
        return len(self._open)


def _pct(ordered: list[float], q: float) -> float:
    """The nearest-rank percentile."""
    if not ordered:
        return math.inf
    return ordered[max(0, math.ceil(q * len(ordered)) - 1)]


@dataclass
class Run:
    """What one seed's run reports. A lost request counts as infinitely slow."""

    metrics: dict[str, float]
    utilisation: dict[str, float]
    peaks: dict[str, int]
    series: dict[str, list[int]] = field(default_factory=dict[str, list[int]])
    batches: list[tuple[int, float]] = field(default_factory=list[tuple[int, float]])


def _report(sim: Sim, client: Client) -> Run:
    span = sim.ended - sim.opened
    lost = client.lost()
    ordered = sorted(client.latencies) + [math.inf] * lost
    total = client.requests
    metrics = {
        "mean": sum(ordered) / len(ordered) if ordered else math.inf,
        "p50": _pct(ordered, 0.5),
        "p99": _pct(ordered, 0.99),
        "p99.9": _pct(ordered, 0.999),
        "throughput": client.outcomes[OK] / span,
        "errors": client.outcomes[ERROR] / total,
        "timeouts": (client.outcomes[TIMEOUT] + lost) / total,
    }
    parts = sim.parts
    if any(isinstance(p, ModelServer) for p in parts):
        metrics["cost"] = client.costs / total
    reads = sum(p.reads for p in parts if isinstance(p, Replicated))
    if any(isinstance(p, Replicated) for p in parts):
        stale = sum(p.stale for p in parts if isinstance(p, Replicated))
        metrics["stale"] = stale / reads if reads else 0.0
    caches = [p for p in parts if isinstance(p, Cache)]
    if caches:
        looked = sum(c.hits + c.misses for c in caches)
        metrics["hit"] = sum(c.hits for c in caches) / looked if looked else 0.0
    lags = sorted(lag for p in parts if isinstance(p, Broker) for lag in p.lags)
    if any(isinstance(p, Broker) for p in parts):
        metrics["lag p99"] = _pct(lags, 0.99)
    busy = [p.tally for p in parts if isinstance(p, Server | Broker | ModelServer)]
    batches = [b for p in parts if isinstance(p, ModelServer) for b in p.batches]
    return Run(
        metrics,
        {t.name: t.utilisation(span) for t in busy},
        {t.name: t.peak for t in sim.tallies if t is not client.tally},
        client.series,
        batches,
    )


type Builder = Callable[[Sim, SimpleNamespace], Client]


def measure(build: Builder, premises: dict[str, float], seed: int) -> Run:
    """One run of a design on one seed: build it, load it, drain it."""
    sim = Sim(seed)
    client = build(sim, SimpleNamespace(**premises))
    client.start()
    sim.run()
    if not sim.ended:
        raise RuntimeError("the load stopped before its last request was sent")
    return _report(sim, client)

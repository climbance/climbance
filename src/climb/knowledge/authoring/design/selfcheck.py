"""The core's analytic checks, each kind against a closed form:
docs/architecture/concepts/design-witness.md."""

import math
import statistics
from collections.abc import Callable
from dataclasses import dataclass
from types import SimpleNamespace

from climb.knowledge.authoring.design.kernel import Exponential, Fixed, Sim, Zipf
from climb.knowledge.authoring.design.measure import Client, Run, measure
from climb.knowledge.authoring.design.model_server import ModelServer
from climb.knowledge.authoring.design.parts import Cache, Replicated, Server

SEEDS = 4
# a pool built from servers inherits their checks
POOLED = ("Server", "Database", "Broker")


@dataclass(frozen=True)
class Check:
    name: str
    kinds: tuple[str, ...]
    measured: float
    expected: float
    tolerance: float

    @property
    def passed(self) -> bool:
        return abs(self.measured - self.expected) <= self.tolerance * self.expected

    def __str__(self) -> str:
        mark = "pass" if self.passed else "FAIL"
        return (
            f"{mark} {self.name}: {self.measured:.4g} against {self.expected:.4g}"
            f" (±{self.tolerance:.0%})"
        )


def _mean(runs: list[Run], metric: str) -> float:
    return statistics.fmean(run.metrics[metric] for run in runs)


def _runs(build: Callable[[Sim, int], Client], requests: int) -> list[Run]:
    def made(sim: Sim, _: SimpleNamespace) -> Client:
        return build(sim, requests)

    return [measure(made, {}, seed) for seed in range(SEEDS)]


def erlang_c(c: int, offered: float) -> float:
    """The chance an arrival waits in an M/M/c queue offered `offered`
    erlangs."""
    top = offered**c / math.factorial(c) * c / (c - offered)
    return top / (sum(offered**k / math.factorial(k) for k in range(c)) + top)


def _pool(c: int, rate: float) -> Check:
    def build(sim: Sim, requests: int) -> Client:
        server = Server(sim, Exponential(1.0), workers=c)
        return Client(sim, server, rate=rate, requests=requests, warmup=2000)

    expected = erlang_c(c, rate) / (c - rate) + 1.0
    name = "M/M/1 mean sojourn, ρ 0.7" if c == 1 else f"Erlang C mean sojourn, c {c}, ρ 0.75"
    return Check(name, POOLED, _mean(_runs(build, 60_000), "mean"), expected, 0.04)


def _model_server() -> list[Check]:
    batch, replicas = 8, 2

    def made(sim: Sim) -> ModelServer:
        return ModelServer(
            sim, 600, 200, 8000.0, 40.0, batch, window=0.01, replicas=replicas, prefix_hit=0.5
        )

    def build(sim: Sim, requests: int) -> Client:
        return Client(sim, made(sim), users=2 * batch * replicas, requests=requests, warmup=200)

    # b prefills of the uncached input, then the output decoded once
    each = batch * 600 * (1 - 0.5) / 8000 + 200 / 40
    runs = _runs(build, 4000)
    took = [t for run in runs for b, t in run.batches if b == batch]
    full = sum(b == batch for run in runs for b, _ in run.batches)
    kinds = ("ModelServer",)
    return [
        Check(
            "model server throughput, full batches",
            kinds,
            _mean(runs, "throughput"),
            replicas * batch / each,
            0.02,
        ),
        Check("model server time per batch", kinds, statistics.fmean(took), each, 0.001),
        Check("model server batches full", kinds, full, sum(len(r.batches) for r in runs), 0.0),
    ]


def _instant(sim: Sim) -> Server:
    return Server(sim, Fixed(1e-9), workers=10_000)


def _cache() -> Check:
    keys, rate, ttl = Zipf(200, 0.8), 50.0, 0.5

    def build(sim: Sim, requests: int) -> Client:
        cache = Cache(sim, _instant(sim), ttl=ttl)
        return Client(sim, cache, rate=rate, keys=keys, requests=requests, warmup=2000)

    # a TTL cache under independent references: Jung, Berger and Balakrishnan
    expected = sum(p * rate * p * ttl / (1 + rate * p * ttl) for p in keys.shares)
    return Check(
        "cache TTL hit ratio", ("Cache",), _mean(_runs(build, 40_000), "hit"), expected, 0.02
    )


def _replica() -> Check:
    keys, rate, writes, lag = Zipf(20, 1.0), 100.0, 0.2, 0.05

    def build(sim: Sim, requests: int) -> Client:
        store = Replicated(sim, _instant(sim), [_instant(sim)], Fixed(lag))
        return Client(
            sim, store, rate=rate, keys=keys, writes=writes, requests=requests, warmup=2000
        )

    # a read is stale when its key had a write in the last `lag` seconds
    expected = sum(p * (1 - math.exp(-rate * writes * p * lag)) for p in keys.shares)
    return Check(
        "replica stale-read rate",
        ("Replicated",),
        _mean(_runs(build, 60_000), "stale"),
        expected,
        0.04,
    )


# Little's law needs no check of its own: every run's tallies hold it, or raise
def analytic() -> list[Check]:
    return [_pool(1, 0.7), _pool(4, 3.0), *_model_server(), _cache(), _replica()]


def refused(checks: list[Check]) -> set[str]:
    return {kind for check in checks if not check.passed for kind in check.kinds}

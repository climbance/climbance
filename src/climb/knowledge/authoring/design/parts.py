"""The component kinds a design is built from:
docs/architecture/concepts/design-witness.md."""

import math
from collections import OrderedDict, deque
from dataclasses import dataclass
from typing import cast

from climb.knowledge.authoring.design.kernel import (
    ERROR,
    OK,
    TIMEOUT,
    Dist,
    Part,
    Reply,
    Request,
    Sim,
    Tally,
)

type Job = tuple[Request, Reply]


def _positive(name: str, value: float) -> None:
    if not value > 0:
        raise ValueError(f"{name} must be above 0, got {value}")


class Server:
    """A pool of `workers` serving one FIFO queue, bounded by `capacity` jobs
    waiting when given."""

    kind = "Server"

    def __init__(
        self,
        sim: Sim,
        service: Dist,
        workers: int = 1,
        capacity: int | None = None,
        name: str = "server",
    ) -> None:
        _positive(f"{name} workers", workers)
        _positive(f"{name} service", service.mean)
        self.sim, self.service, self.workers, self.capacity = sim, service, workers, capacity
        sim.parts.append(self)
        self.tally = Tally(sim, name, workers)
        self.queue: deque[Job] = deque()
        self.slow = 1.0
        self.down = False
        self._epoch = 0

    def call(self, req: Request, reply: Reply) -> None:
        if self.down or (self.capacity is not None and len(self.queue) >= self.capacity):
            reply(ERROR)
            return
        job = (req, reply)
        self.tally.enter(job)
        if self.tally.busy < self.workers:
            self._start(job)
        else:
            self.queue.append(job)

    def _start(self, job: Job) -> None:
        self.tally.working(1)
        epoch = self._epoch
        self.sim.after(
            self.service.draw(self.sim.rng) * self.slow, lambda: self._finish(job, epoch)
        )

    def _finish(self, job: Job, epoch: int) -> None:
        if epoch != self._epoch:
            return  # failed when the server went down
        self.tally.working(-1)
        self.tally.leave(job)
        if self.queue:
            self._start(self.queue.popleft())
        job[1](OK)

    def fail(self) -> None:
        """Down: every job held fails, and every new one until `recover`."""
        self.down = True
        self._epoch += 1
        held = cast("list[Job]", self.tally.held())
        self.queue.clear()
        self.tally.working(-self.tally.busy)
        for job in held:
            self.tally.leave(job)
        for job in held:
            job[1](ERROR)

    def recover(self) -> None:
        self.down = False


class Balancer:
    """Spreads calls over its targets, `round_robin` or `least_connections`."""

    kind = "Balancer"

    def __init__(self, sim: Sim, targets: list[Part], policy: str = "round_robin") -> None:
        if policy not in ("round_robin", "least_connections") or not targets:
            raise ValueError(f"a balancer needs targets and a known policy, got {policy!r}")
        self.targets, self.policy = targets, policy
        self.open = [0] * len(targets)
        self._next = 0

    def call(self, req: Request, reply: Reply) -> None:
        if self.policy == "round_robin":
            i = self._next
            self._next = (i + 1) % len(self.targets)
        else:
            i = min(range(len(self.targets)), key=self.open.__getitem__)
        self.open[i] += 1

        def back(outcome: str) -> None:
            self.open[i] -= 1
            reply(outcome)

        self.targets[i].call(req, back)


def _spread(key: int) -> int:
    # Knuth's multiplicative hash, so neighbouring keys land on different shards
    return (key * 2654435761) % 2**32


class Database:
    """A server pool per shard, each key on the shard its hash names, so a hot
    key loads one shard alone."""

    kind = "Database"

    def __init__(
        self,
        sim: Sim,
        service: Dist,
        shards: int = 1,
        workers: int = 1,
        capacity: int | None = None,
        name: str = "db",
    ) -> None:
        _positive(f"{name} shards", shards)
        self.shards = [
            Server(sim, service, workers, capacity, f"{name}[{i}]") for i in range(shards)
        ]

    def call(self, req: Request, reply: Reply) -> None:
        self.shards[_spread(req.key) % len(self.shards)].call(req, reply)


class Cache:
    """A key store in front of `backend`: a read hit answers after `latency`,
    a miss reads the backend and fills the entry for `ttl` seconds. A write
    goes to the backend, then deletes the entry (`aside`) or sets it
    (`write_through`). `capacity` entries at most, the least recent evicted."""

    kind = "Cache"

    def __init__(
        self,
        sim: Sim,
        backend: Part,
        ttl: float = math.inf,
        mode: str = "aside",
        latency: float = 0.0,
        capacity: int | None = None,
    ) -> None:
        if mode not in ("aside", "write_through"):
            raise ValueError(f"a cache is aside or write_through, got {mode!r}")
        _positive("ttl", ttl)
        self.sim, self.backend, self.ttl, self.mode = sim, backend, ttl, mode
        sim.parts.append(self)
        self.latency, self.capacity = latency, capacity
        self.entries: OrderedDict[int, float] = OrderedDict()
        self.hits = self.misses = 0

    def _set(self, key: int) -> None:
        self.entries[key] = self.sim.now + self.ttl
        self.entries.move_to_end(key)
        if self.capacity is not None and len(self.entries) > self.capacity:
            self.entries.popitem(last=False)

    def call(self, req: Request, reply: Reply) -> None:
        if self.latency:
            self.sim.after(self.latency, lambda: self._serve(req, reply))
        else:
            self._serve(req, reply)

    def _serve(self, req: Request, reply: Reply) -> None:
        key = req.key
        if req.write:

            def written(outcome: str) -> None:
                if outcome == OK:
                    if self.mode == "aside":
                        self.entries.pop(key, None)
                    else:
                        self._set(key)
                reply(outcome)

            self.backend.call(req, written)
            return
        expiry = self.entries.get(key)
        if expiry is not None and expiry > self.sim.now:
            self.entries.move_to_end(key)
            self._count(hit=True)
            reply(OK)
            return
        self._count(hit=False)

        def filled(outcome: str) -> None:
            if outcome == OK:
                self._set(key)
            reply(outcome)

        self.backend.call(req, filled)

    def _count(self, hit: bool) -> None:
        if self.sim.measuring:
            self.hits += hit
            self.misses += not hit


class Replicated:
    """Writes go to the primary; reads go round-robin to the replicas, each of
    which applies a write `lag` after the primary answered it. A read answered
    before the latest write on its key reached the replicas is stale."""

    kind = "Replicated"

    def __init__(self, sim: Sim, primary: Part, replicas: list[Part], lag: Dist) -> None:
        if not replicas:
            raise ValueError("a replicated store needs a replica")
        self.sim, self.primary, self.replicas, self.lag = sim, primary, replicas, lag
        sim.parts.append(self)
        self.applied: dict[int, float] = {}
        self.reads = self.stale = 0
        self._next = 0

    def call(self, req: Request, reply: Reply) -> None:
        key = req.key
        if req.write:

            def committed(outcome: str) -> None:
                if outcome == OK:
                    at = self.sim.now + self.lag.draw(self.sim.rng)
                    self.applied[key] = max(at, self.applied.get(key, at))
                reply(outcome)

            self.primary.call(req, committed)
            return
        replica = self.replicas[self._next]
        self._next = (self._next + 1) % len(self.replicas)

        def read(outcome: str) -> None:
            if outcome == OK:
                req.stale = self.applied.get(key, -math.inf) > self.sim.now
                if self.sim.measuring:
                    self.reads += 1
                    self.stale += req.stale
            reply(outcome)

        replica.call(req, read)


class Broker:
    """A queue in front of `consumer`: a call is acknowledged after `latency`
    unless `capacity` messages wait, and `consumers` calls run at once. Each
    message's lag, from its acknowledgement to its consumption, is kept."""

    kind = "Broker"

    def __init__(
        self,
        sim: Sim,
        consumer: Part,
        consumers: int = 1,
        capacity: int | None = None,
        latency: float = 0.0,
        name: str = "broker",
    ) -> None:
        _positive(f"{name} consumers", consumers)
        self.sim, self.consumer, self.consumers = sim, consumer, consumers
        sim.parts.append(self)
        self.capacity, self.latency = capacity, latency
        self.tally = Tally(sim, name, consumers)
        self.backlog: deque[Request] = deque()
        self.lags: list[float] = []

    def call(self, req: Request, reply: Reply) -> None:
        if self.capacity is not None and len(self.backlog) >= self.capacity:
            reply(ERROR)
            return
        self.sim.after(self.latency, lambda: self._ack(req, reply))

    def _ack(self, req: Request, reply: Reply) -> None:
        self.tally.enter(req)
        if self.tally.busy < self.consumers:
            self._consume(req)
        else:
            self.backlog.append(req)
        reply(OK)

    def _consume(self, req: Request) -> None:
        self.tally.working(1)
        came = self.sim.now

        def done(_: str) -> None:
            self.tally.working(-1)
            self.tally.leave(req)
            if self.sim.measuring:
                self.lags.append(self.sim.now - came)
            if self.backlog:
                self._consume(self.backlog.popleft())

        self.consumer.call(req, done)


@dataclass
class Breaker:
    """Opens after `failures` failed attempts in a row and fails every call
    fast for `cooldown` seconds; then one more failure opens it again."""

    failures: int
    cooldown: float
    failed: int = 0
    until: float = -math.inf


class Edge:
    """A network hop to `target`: `latency` each way, a `timeout` per attempt,
    `retries` more attempts after a failure with `backoff` doubling, and an
    optional circuit breaker. `cut` drops every call, as a partition does."""

    kind = "Edge"

    def __init__(
        self,
        sim: Sim,
        target: Part,
        latency: float = 0.0,
        timeout: float | None = None,
        retries: int = 0,
        backoff: float = 0.0,
        breaker: Breaker | None = None,
    ) -> None:
        if retries < 0 or latency < 0:
            raise ValueError("an edge's latency and retries are not negative")
        self.sim, self.target, self.latency, self.timeout = sim, target, latency, timeout
        sim.parts.append(self)
        self.retries, self.backoff, self.breaker = retries, backoff, breaker
        self.extra = 0.0
        self.cut = False

    def call(self, req: Request, reply: Reply) -> None:
        self._attempt(req, reply, 0)

    def _attempt(self, req: Request, reply: Reply, k: int) -> None:
        breaker = self.breaker
        if breaker and self.sim.now < breaker.until:
            reply(ERROR)
            return
        settled = False

        def settle(outcome: str) -> None:
            nonlocal settled
            if settled:
                return  # an answer after the timeout, or the timeout after it
            settled = True
            self._record(outcome)
            if outcome != OK and k < self.retries:
                wait = self.backoff * 2**k
                self.sim.after(wait, lambda: self._attempt(req, reply, k + 1))
            else:
                reply(outcome)

        if self.timeout is not None:
            self.sim.after(self.timeout, lambda: settle(TIMEOUT))
        if self.cut:
            return
        hop = self.latency + self.extra
        back: Reply = lambda outcome: self.sim.after(hop, lambda: settle(outcome))  # noqa: E731
        self.sim.after(hop, lambda: self.target.call(req, back))

    def _record(self, outcome: str) -> None:
        breaker = self.breaker
        if breaker is None:
            return
        if outcome == OK:
            breaker.failed = 0
            return
        breaker.failed += 1
        if breaker.failed >= breaker.failures:
            breaker.until = self.sim.now + breaker.cooldown
            breaker.failed = breaker.failures - 1

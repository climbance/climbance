import pytest

from climb.knowledge.authoring.design import (
    Balancer,
    Bound,
    Breaker,
    Broker,
    Cache,
    Client,
    Database,
    Edge,
    Exponential,
    Fixed,
    Lognormal,
    ModelServer,
    Replicated,
    Server,
    Zipf,
    decide,
    down,
    partition,
    spike,
)
from climb.knowledge.authoring.design.kernel import OK, LittleError, Reply, Request
from climb.knowledge.authoring.design.measure import measure
from climb.knowledge.authoring.design.selfcheck import Check, analytic, refused


def pooled(sim, p):
    return Client(sim, Server(sim, Exponential(0.01), workers=p.workers), rate=p.rate)


def test_a_run_repeats_exactly_for_its_seed():
    """No thread and no wall clock: the seed decides every number."""
    premises = {"workers": 2, "rate": 150.0}

    one, two = measure(pooled, premises, 3), measure(pooled, premises, 3)

    assert one.metrics == two.metrics
    assert one.metrics != measure(pooled, premises, 4).metrics


def test_every_analytic_check_passes():
    """A kind that fails its closed form may not appear in a design."""
    checks = analytic()

    assert [str(c) for c in checks if not c.passed] == []
    assert refused(checks) == set()


def test_a_failed_check_refuses_each_kind_it_covers():
    """A pool is built from servers, so the server's check covers it too."""
    failed = Check("M/M/1", ("Server", "Database", "Broker"), 4.0, 3.33, 0.04)

    assert refused([failed]) == {"Server", "Database", "Broker"}


class Twice:
    """A part answering every call twice."""

    def call(self, req: Request, reply: Reply) -> None:
        reply(OK)
        reply(OK)


def test_a_job_answered_twice_breaks_littles_law():
    """Little's law is held on every run, so a bookkeeping fault raises."""

    def build(sim, _):
        return Client(sim, Twice(), rate=10.0, requests=50, warmup=5)

    with pytest.raises(LittleError):
        measure(build, {}, 0)


def test_a_server_down_fails_its_calls_until_it_recovers():
    """A node down at t is a fault event, timed from the end of the warm-up."""

    def build(sim, _):
        server = Server(sim, Fixed(0.005))
        down(sim, server, at=1.0, until=2.0)
        return Client(sim, server, rate=100.0, requests=1000, warmup=100)

    errors = measure(build, {}, 0).metrics["errors"]

    assert errors == pytest.approx(0.1, abs=0.02)


def test_a_partition_times_out_each_call_and_a_breaker_fails_fast():
    """A cut edge drops calls; the breaker stops waiting on them."""

    def build(sim, p):
        breaker = Breaker(failures=3, cooldown=5.0) if p.breaker else None
        edge = Edge(sim, Server(sim, Fixed(0.001), 4), timeout=0.2, breaker=breaker)
        partition(sim, edge, at=0.0, until=3.0)
        return Client(sim, edge, rate=50.0, requests=200, warmup=10)

    plain, guarded = measure(build, {"breaker": 0}, 0), measure(build, {"breaker": 1}, 0)

    assert plain.metrics["timeouts"] > 0.6
    assert guarded.metrics["timeouts"] < 0.05
    assert guarded.metrics["errors"] > 0.9


def test_retries_lift_the_load_a_slow_spell_puts_on_a_server():
    """Each retry is another call on the same pool."""

    def build(sim, p):
        server = Server(sim, Fixed(0.02), workers=4, name="pool")
        spike(sim, server, at=0.0, until=2.0, factor=10.0)
        edge = Edge(sim, server, timeout=0.1, retries=p.retries)
        return Client(sim, edge, rate=100.0, requests=400, warmup=50)

    none, two = measure(build, {"retries": 0}, 0), measure(build, {"retries": 2}, 0)

    assert two.utilisation["pool"] > none.utilisation["pool"]


def test_a_hot_key_loads_one_shard_alone():
    """A shard per partition key: Zipf traffic piles onto key 0's shard."""

    def build(sim, p):
        db = Database(sim, Exponential(0.002), shards=4, name="db")
        return Client(sim, db, rate=400.0, keys=Zipf(50, p.s), requests=4000)

    flat, hot = measure(build, {"s": 0.0}, 0), measure(build, {"s": 2.0}, 0)

    assert max(hot.utilisation.values()) > 2 * max(flat.utilisation.values())


def test_a_write_through_cache_hits_where_an_aside_cache_misses():
    """Aside deletes the entry on a write, write-through sets it."""

    def build(sim, p):
        db = Server(sim, Fixed(0.001), workers=8)
        cache = Cache(sim, db, mode=p.mode)
        return Client(sim, cache, rate=200.0, keys=Zipf(20, 0.0), writes=0.3)

    modes = ("aside", "write_through")
    hits = {mode: measure(build, {"mode": mode}, 0).metrics["hit"] for mode in modes}

    assert hits["write_through"] > hits["aside"] + 0.2


def test_a_longer_replica_lag_serves_more_stale_reads():
    """A read is stale while its key's last write has not reached a replica."""

    def build(sim, p):
        primary = Server(sim, Lognormal(0.002, 0.5), workers=4)
        replica = Server(sim, Lognormal(0.002, 0.5), workers=4)
        store = Replicated(sim, primary, [replica], Fixed(p.lag))
        return Client(sim, store, rate=200.0, keys=Zipf(100, 1.0), writes=0.1)

    short, long = (measure(build, {"lag": lag}, 0).metrics["stale"] for lag in (0.01, 0.5))

    assert 0 < short < long


def test_a_broker_acknowledges_at_once_and_keeps_each_lag():
    """The caller's latency is the acknowledgement; the backlog is the lag."""

    def build(sim, _):
        broker = Broker(sim, Server(sim, Fixed(0.009)), consumers=1)
        return Client(sim, broker, rate=100.0, requests=1000, warmup=100)

    run = measure(build, {}, 0)

    assert run.metrics["p99"] == 0.0
    assert run.metrics["lag p99"] > 0.009


def test_least_connections_avoids_the_slow_target():
    """Round-robin sends a slow server its share; least-connections does not."""

    def build(sim, p):
        fast = Server(sim, Fixed(0.002), name="fast")
        slow = Server(sim, Fixed(0.02), name="slow")
        return Client(sim, Balancer(sim, [fast, slow], p.policy), rate=40.0)

    rr = measure(build, {"policy": "round_robin"}, 0).metrics["p99"]
    lc = measure(build, {"policy": "least_connections"}, 0).metrics["p99"]

    assert lc < rr


def test_a_larger_batch_serves_more_and_waits_longer():
    """The model server's trade-off: throughput against latency."""

    def build(sim, p):
        model = ModelServer(sim, 500, 100, 10_000.0, 50.0, batch=p.batch, window=0.05)
        return Client(sim, model, users=32, requests=600, warmup=64)

    one, eight = measure(build, {"batch": 1}, 0), measure(build, {"batch": 8}, 0)

    assert eight.metrics["throughput"] > 4 * one.metrics["throughput"]
    assert eight.metrics["p50"] < one.metrics["p50"]


def shared(sim, p):
    return Client(sim, Server(sim, Exponential(0.01), workers=1), rate=p.rate)


def split(sim, p):
    return Client(sim, Server(sim, Exponential(0.01), workers=2), rate=p.rate)


POOLS = {"one worker": shared, "two workers": split}


def test_decide_holds_the_one_design_meeting_the_bound():
    """One design meets, every other fails, and no move of 20% changes it."""
    out = decide(POOLS, {"rate": 60.0}, Bound("p99", under=0.07), parallel=False)

    assert out.splitlines()[-1] == "holds: two workers"


def test_decide_refuses_a_premise_stated_near_its_turning_point():
    """At 80% of 60 a second, one worker's p99 is under 95 ms as well."""
    out = decide(POOLS, {"rate": 60.0}, Bound("p99", under=0.095), parallel=False)

    assert out.splitlines()[-1] == "refused: rate at 80% gives no key"


def test_decide_refuses_a_move_a_component_rejects():
    """A share moved past 1 is out of range: the premise is stated otherwise."""

    def quick(sim, p):
        return Client(sim, Server(sim, Fixed(0.001)), rate=10.0, writes=p.writes)

    def slow(sim, p):
        return Client(sim, Server(sim, Fixed(0.2)), rate=10.0, writes=p.writes)

    out = decide(
        {"quick": quick, "slow": slow}, {"writes": 0.9}, Bound("p99", under=1.0), parallel=False
    )

    assert out.splitlines()[-1] == (
        "refused: writes at 120%: writes lies in [0, 1], and requests are counted from 1"
    )

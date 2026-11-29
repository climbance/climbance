# The design witness core

The witness core is the discrete-event simulator a trade-off claim's
`design_witness` builds its designs with. It lives in
`src/climb/knowledge/authoring/design/`, on the authoring path: the module
check runs it, and no learner's request reaches it.
`docs/authoring/concepts.md`, under `## Claims about a design`, gives the
claim it proves and the acceptance rule. Rule 37 of `docs/authoring/rules.md`
gives the check.

A witness run proves a key under the item's stated model. It says what the
stated designs do under the stated premises, as arithmetic says what an
estimate gives. No doc, lesson or screen calls a design verified by it.

The core is the kernel of the later design simulator, which judges a design a
learner draws. A design language, a canvas and hidden scenarios belong to that
simulator and are not built here.

## The kernel

- **Simulated time and a priority queue of events.** `Sim` holds the clock,
  a heap of timed callbacks and one `random.Random` seeded per run. An event
  is an arrival, a service done, a timeout, a fault or a recovery.
- **No thread and no wall clock.** A run repeats exactly for its seed, so a
  witness's printed output is compared exactly by rule 37.
- **A request is answered through a callback.** Each component's `call(req,
  reply)` calls `reply` once, with `ok`, `error` or `timeout`. A component
  in front of another passes its own callback down. A request no component
  answers is lost.
- **The warm-up is counted in requests.** The client discards its first
  `warmup` requests and measures the next `requests`. A fault's times count
  from the end of the warm-up, since the warm-up's length in seconds depends
  on the load.
- **A run ends once every event is spent.** The client stops sending after
  its last measured request, and the run drains what is in flight. A request
  still unanswered then counts as infinitely slow in every percentile and as
  a timeout in the rates. This keeps an overloaded design from passing a
  latency bound by leaving its slowest requests unfinished.

## The component kinds

| Kind | What it models |
|---|---|
| `Client` | An open load of λ requests a second, or a closed load of N users with a think time. Each request reads, or writes with a stated share, a key drawn from a Zipf popularity |
| `Server` | A pool of c workers on one FIFO queue, bounded or not, with an exponential, lognormal or fixed service time |
| `Balancer` | Round-robin or least-connections over its targets |
| `Cache` | A key store with a TTL and an optional LRU capacity, cache-aside or write-through. Its hit ratio comes from the client's key stream, not from a stated number |
| `Database` | A `Server` per shard, a key on the shard its hash names, so a hot key loads one shard |
| `Broker` | A queue acknowledging each message, bounded or not, with c consumers, keeping each message's lag |
| `Replicated` | Writes to a primary, reads round-robin over replicas that apply each write a lag later, counting stale reads |
| `Edge` | A hop with a latency each way, a timeout per attempt, retries with doubling backoff and an optional circuit breaker |
| `ModelServer` | Replicas forming batches by a size and a window, with prefill and decode rates, input and output lengths, a prefix-cache hit share and a cost per token |

- **A model server's batch of b takes `b · input · (1 − hit) / prefill_tps +
  output / decode_tps`.** Prefill grows with the batch and decoding does not,
  so a larger batch serves more requests a second and holds each one longer.
  This is the batching trade-off at the level the AI-serving slice asks.
- **A replica applies a write at no cost to its workers.** The stale-read
  rate depends on the lag alone, and a replica's capacity serves reads only.
- **The breaker opens after its count of failures in a row, for its cooldown.**
  After the cooldown one more failure opens it again. The half-open state is
  collapsed into that rule, since the trade-offs the module asks need no
  separate probe.

Faults are events: `down` fails a server's held jobs and every call until it
recovers, `spike` multiplies a server's service time or an edge's latency, and
`partition` makes an edge drop every call.

## What a run reports

`measure` runs one design on one seed and returns a `Run`. A `Run` holds
these figures.

- **Latency** at p50, p99 and p99.9 over the answered requests, and the mean.
- **Throughput**, the error rate and the timeout rate.
- **Each pool's utilisation and the peak count it held.** Ten samples of each
  count across the measured window give the queue length over time.
- **A figure per kind present.** The stale-read share where a `Replicated`
  serves, the hit ratio where a `Cache` serves, the lag p99 where a `Broker`
  serves, and the cost per request where a `ModelServer` serves.

## Little's law on every run

Every place that holds jobs keeps a `Tally`: a count integrated over the
measured window, and each job's time in the place clipped to that window.
Over a finite window the two are equal for every sample path, which is
Little's law L = λW in its exact form. The run compares them when the window
closes and raises `LittleError` on a difference.

A difference means a job was lost from the count or answered twice. The check
caught one such fault while the core was built: a closed load closed its
window once per user instead of once.

## The acceptance rule

`decide(designs, premises, bound)` applies the rule `concepts.md` states, so
no witness re-implements it.

- **Each design runs on seeds 0 to 19.** A design meets the bound when the 95%
  confidence interval of its metric's mean, by Student's t with 19 degrees of
  freedom, lies inside it. A design fails when the interval lies outside it,
  and is undecided otherwise.
- **The key holds when one design meets and every other fails.**
- **Each premise is then moved to 80% and to 120%, one at a time.** An
  integer premise is rounded, so a count of workers stays a count. A verdict
  that changes refuses the claim. A move a component rejects as out of range,
  such as a share above 1, refuses it too, and the author states the premise
  another way.
- **The bound is written in the witness, not in `premises`**, so no move
  reaches it.
- **The last line is `holds: <design>` or `refused: <reason>`.** Every number
  is printed to three significant figures.

`decide` forks a worker per core for the seeds. Fork lets each worker inherit
the builders the witness defined, so a builder need not be picklable. A caller
with threads running passes `parallel=False`, since forking a threaded process
can deadlock.

## The analytic checks

`selfcheck.analytic()` runs each kind against a closed form, on four seeds.
The module check runs the checks before any witness, keyed by a digest of the
core's source, so a changed core runs them again. Each check refuses the
kinds it covers when it fails, and a witness importing a refused kind is
refused.

| Check | Kinds | Measured | Closed form | Tolerance |
|---|---|---|---|---|
| M/M/1 mean sojourn, ρ 0.7 | Server, Database, Broker | 3.314 | 3.333 | 4% |
| Erlang C mean sojourn, c 4, ρ 0.75 | Server, Database, Broker | 1.518 | 1.509 | 4% |
| Model server throughput, full batches | ModelServer | 3.019 | 3.019 | 2% |
| Model server time per batch | ModelServer | 5.3 | 5.3 | 0.1% |
| Cache TTL hit ratio, Zipf 0.8 over 200 keys | Cache | 0.2561 | 0.2558 | 2% |
| Replica stale-read rate, Zipf 1.0 over 20 keys | Replicated | 0.1142 | 0.1114 | 4% |

- **The cache's closed form is the TTL cache under independent references.**
  A key read at rate λ with a TTL τ hits with chance λτ / (1 + λτ), after
  Jung, Berger and Balakrishnan.
- **A read at a replica is stale with chance 1 − e^(−wℓ)**, for writes on its
  key at rate w and a lag ℓ.
- **`Client`, `Balancer` and `Edge` hold no queue with a closed form.** Each
  is checked by Little's law on every run, and by the behaviour tests in
  `tests/test_design_witness.py`.
- **Each tolerance sits above the noise of four seeds.** The stale-read check
  measured 2.5% above its closed form on its own seeds. Twelve other seeds on
  one key measured 0.2% below, so the gap is noise, and the tolerance is 4%.
- **Every check is seeded**, so a check passes or fails the same way on every
  machine.

## Measurements

Measured on the author's machine in November 2026, Python 3.15.2.

- **One run of 7,000 requests takes about 10 ms.**
- **The analytic checks take 2.7 s together.**
- **The sample item takes 4 s in the module check.** That item compares a
  cache-aside with one read replica in front of a database, over nine
  premises: 2 designs, 20 seeds and 19 sets of premises, 760 runs. Run on one
  core it took 25 s, so a design witness's timeout is 180 s, beside the 20 s
  every other snippet has.
- **The item's key turns with the load.** At 1,500 requests a second the
  cache-aside holds a p99 under 50 ms and the replica fails it at 80% and at
  120% of the load. At 1,100 a second, 80% of the load leaves the replica
  under the bound too, and the check refuses the claim.
  `tests/test_module_check_designs.py` pins both.
- **A run seldom overturns a key written from premises, and often refuses
  one.** `design-witness-overturns.md` gives the measurement over fifty
  items.

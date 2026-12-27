# ADR 0002. Admit lab work separately from submissions

**Accepted on 19 December 2026.** The separate slots have shipped. The lab
runtime is **Planned**.

## Context

The [broker](../broker/README.md) admitted all sandbox work under one lock. A
lab worker could wait for a model while holding the only slot. A submission
could then exceed its queue deadline before the judge ran any code.

The single lock also protected verdicts. A submission is judged by wall clock,
so CPU load beside it can change a verdict near the time limit.

## Decision

Give Algorithms and the lab independent queues, admission limits and
sandbox resource limits. A full or unavailable lab queue can delay
or refuse lab work. The lab never borrows the Algorithms slot.

Lab work can now execute beside a submission and compete with it for
the CPU. This decision accepts that risk to remove the wait, and limits the
risk in two ways:

- Each workload starts with one slot, 1 vCPU and 512 MiB of memory. On
  28 December 2026 the lab went to four slots, each with these limits. One lab
  waiting for a model had held up every other lab.
- The lab's sandboxes together have the lower CPU priority, so a submission is
  served first when the processors are busy.

An [AI run](../concepts/terms/ai-engineering.md) under the harness stays under
the submission lock. Only lab work uses the new queue.

Run the lab runtime independently of the API. Only the broker holds the
container runtime socket and selects the sandbox configuration.
Execute hosted learner code in a [sandbox](../sandbox/README.md) with
gVisor and no network access. The trusted backend validates operations and
makes model calls. Credentials stay outside learner code and the browser.

## Alternatives

One queue with submission priority still leaves an active model wait
holding the slot. Separate hosts reduce contention but add deployment and
monitoring work. Start on one host and measure interference.

Half a processor for the lab would leave more for submissions. Under
gVisor it paused learner code for up to 100 ms, which distorts the
[simulated duration](0003-run-replay.md) derived from execution time.

## Consequences

Compare identical submissions with the lab idle, waiting for a model
and using CPU. Include solutions near the time limit. Measure queue wait,
execution time, verdicts, memory pressure and API latency separately.

Move the lab runtime and its sandbox capacity to a separate host if overlap
changes verdicts, degrades responsiveness or exhausts available capacity.
Keep the lab's API stable across that move. Reassess the deployment
before a lab can continue in the background after its learner leaves.

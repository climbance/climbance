# ADR 0002. Admit Playground work separately from submissions

**Accepted on 19 December 2026.** Implementation is **Planned**.

## Context

The [broker](../broker/README.md) admits all sandbox work under one lock. A
lab worker can wait for a model while holding the only slot. A submission can
then exceed its queue deadline before the judge runs any code.

The single lock also protects verdicts. A submission is judged by wall clock,
so CPU load beside it can change a verdict near the time limit.

## Decision

Give Algorithms and Playground independent queues, admission limits and
sandbox resource limits. A full or unavailable Playground queue can delay
or refuse Playground work. Playground never borrows the Algorithms slot.

Playground work can now execute beside a submission and compete with it for
the CPU. This decision accepts that risk to remove the wait, and limits the
risk in two ways:

- Each workload starts with one slot, 1 vCPU and 512 MiB of memory.
- Playground's sandbox has the lower CPU priority, so a submission is served
  first when the processors are busy.

An [AI run](../concepts/terms/ai-engineering.md) under the harness stays under
the submission lock. Only Playground work uses the new queue.

Run the Playground worker independently of the API. Only the broker holds
the container runtime socket and selects the sandbox configuration.
Execute hosted learner code in a [sandbox](../sandbox/README.md) with
gVisor and no network access. The trusted backend validates operations and
makes model calls. Credentials stay outside learner code and the browser.

## Alternatives

One queue with submission priority still leaves an active model wait
holding the slot. Separate hosts reduce contention but add deployment and
monitoring work. Start on one host and measure interference.

Half a processor for Playground would leave more for submissions. Under
gVisor it paused learner code for up to 100 ms, which distorts the
[simulated duration](0003-run-replay.md) derived from execution time.

## Consequences

Compare identical submissions with Playground idle, waiting for a model
and using CPU. Include solutions near the time limit. Measure queue wait,
execution time, verdicts, memory pressure and API latency separately.

Move the worker and its sandbox capacity to a separate host if overlap
changes verdicts, degrades responsiveness or exhausts available capacity.
Keep the Playground API stable across that move. Reassess the deployment
before a lab can continue in the background after its learner leaves.

When this ships, update the broker's rule that a submission runs beside no
other work.

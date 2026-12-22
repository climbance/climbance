# ADR 0003. Keep the lab's world and history on the server

**Accepted on 19 December 2026, revised on 22 December 2026.**
Implementation is **Planned**.

## Context

A learner builds a system in a [lab](../concepts/terms/ai-engineering.md) and
edits it while it works. They pause to inspect a result, change a lab worker
and send the same question again. Comparing the two answers requires the
revision, the inputs and the time of each operation.

Executing the same code again can produce another model reply and another
charge. Reviewing past work must therefore read a record.

## Decision

The server owns the lab's world: its clock, compute, queues, stored data and
credits. Trusted code outside the sandbox validates each action, charges
credits and verifies projects. Learner code cannot change those rules.

The lab's history is one append-only sequence of traces, in the order of
simulated time. Each operation appends a trace naming its revision, inputs,
outputs, start, end, resources used and any error. Model exchanges and their
costs are recorded with the trace. An edit appends the revision it created
and the time the revision took effect.

Resuming interrupted work never repeats a charge or a save. An interrupted
operation may restart, and it reuses the model replies and the saves already
recorded.

Authorize every read by the lab's owner. Reading history on any device
executes no code and makes no model call. Exclude credentials, hidden
verification cases, private model reasoning and Python process state.

## Alternatives

A browser-owned simulation depends on the tab staying open. Regenerating
history from a seed assumes repeatable model replies. Process checkpoints
would require a way to restore live Python and pending external calls.

A separate run record per start would fix one revision for each record. Every
edit would then start a new record and split the history.

## Consequences

Resuming without a repeated charge or save requires storing each model reply
and each save before the operation uses it.

The history grows with use, so bound each payload and make truncation
visible. It stays until the learner deletes it or their account. Account
export and deletion must cover it. Store assistant conversations separately,
so the learner can keep the history without saving chat.

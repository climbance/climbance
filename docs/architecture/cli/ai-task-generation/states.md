# Writing an AI task, as states

The steps in `README.md` `## Generating a retrieval task`, held as durable
state. An AI draft is stored as it is written, so a step that fails leaves
the AI draft where it stopped, and the calls before that step stay paid for.
The machine follows a problem's, in `../generation/states.md`.

```mermaid
flowchart TB
  D["drafted"] -->|"<b>queries</b>: a query per planted fact"| C["cased"]
  C -->|"code decides each case's slice; a case in two is dropped"| S["sliced"]
  S -->|"<b>key</b>: the key site names each key; a disagreement drops the case"| F["confirmed"]
  F -->|"the split, then the server grades both components twice"| G["graded"]
  G -->|"the gate sets the bar and the floors"| L(["landed"])

  D -.->|"no_value"| X(["rejected<br/><i>terminal, and names the gate</i>"])
  F -.->|"too_few"| X
  G -.->|"not_separated · over_budget"| X

  D ==>|"the query call failed"| Z(["held<br/><i>at the state it reached; a resume re-enters at the<br/>first step whose configuration or prompt hash moved</i>"])
  S ==>|"the key call failed"| Z
  F ==>|"the server grading failed · the two gradings differ"| Z
  F -->|"a slice short of its count: the queries again, at most twice"| C
```

The corpus site is not an edge. An AI draft exists only once that call
answered, and a second corpus call writes a different task.

## The states

- **A state per step that can fail**: drafted, cased, sliced, confirmed,
  graded, landed. The names are the steps in `README.md`, in their order.
- **`AITaskStatus` governs a task that exists**: created, retired. This machine
  governs the writing, and its last state is `AITaskStatus`'s first. The two
  stay apart, as a problem's two machines do.
- **A slice short of its count sends the AI draft back to `cased`.** The query
  site is asked again for that slice's documents alone, at most twice, as the
  discrimination site is asked at most twice. This is the one edge that moves a
  state back. The cases already confirmed stay, so the second pass re-pays the
  query call and the key call for the new cases alone.
- **`rejected` is terminal and names its gate.** `no_value` is a corpus with
  no planted fact left inside its documents. `too_few` is a slice still short
  after the second query pass. The grading's two gates are in
  `landing-gate.md`.
- **Two gradings that differ hold the AI draft rather than reject it.** The
  dataset cannot make one submission score twice differently, so the fault is
  in the harness or the model access. A resume grades again once that fault is
  fixed.

## What an AI draft holds

- **An AI draft holds every output a call produced**: the setting, the
  documents with their planted facts, each query with its key, and each key
  site's verdict. Its id is the writing id, as a problem's draft's is.
- **The slices, the candidates and the split are not in the AI draft.** Code
  derives each of them from the stored outputs and the seed, so a resume
  derives them again without a call.
- **The AI draft holds the server's gradings once the grading step answered.**
  The gate reads them, and a gate rejection is readable on the AI draft
  afterwards.
- **The AI draft is its own table, `ai_drafts`, beside `drafts`.** A problem's
  draft holds a statement and solutions, and an AI draft holds a corpus and
  queries. One table carrying both would leave half its columns empty on
  every row.

## What a problem's writing gives it

- **The site outcome is reused, with three sites added**: corpus, queries and
  key. A target of a third kind, `target_task_kind`, names the task kind where
  a problem's site outcome names a template or a technique. The landed AI task
  is named where a problem's site outcome names a problem.
- **A gate is filed under the site whose answer made it decidable.** A
  dropped case is counted on the key site's record, and a case in two slices
  on the query site's. The grading's gates are filed on the AI draft, since
  no site answered them.
- **The call log is reused unchanged.** Each call carries its provenance, as
  `../calls.md` gives.
- **A resume is `ai-task generate --resume`**, over every held AI draft. It
  starts at the first step whose configuration or prompt hash moved, as a
  problem's resume does, and at the grading where the harness or the model
  access moved.
- **The AI drafts are listed by `ai-task generate --drafts`**, each named by
  its state, its gate and the step a resume would start at.

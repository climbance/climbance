# Writing an AI task, as states

The steps in `README.md` `## Generating a retrieval task`, held as durable
state. An AI draft is stored as it is written, so a step that fails leaves
the AI draft where it stopped, and the calls before that step stay paid for.
The machine follows a problem's, in `../generation/states.md`.

```mermaid
flowchart TB
  D["drafted"] -->|"<b>queries</b>: a query per planted fact"| C["cased"]
  C -->|"code decides each case's slice"| S["sliced"]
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
- **An extraction AI draft passes the same states**, as `extraction.md`
  gives. `drafted` holds the setting and the schema, and is held there while a
  shape's corpus call fails. Code alone reaches `cased`, since no query site
  runs. A short slice asks the corpus site's call for that slice's shape
  again, at most twice, and its new documents re-enter at `cased`.
- **`rejected` is terminal and names its gate.** `no_value` is a corpus with
  no planted fact left inside its documents, or an extraction schema code
  refused. `too_few` is a slice still short after the second pass, of the
  query site or of an extraction shape's corpus call. The grading's two gates
  are in `landing-gate.md`.
- **Two gradings that differ hold the AI draft rather than reject it.** The
  dataset cannot make one submission score twice differently, so the fault is
  in the harness or the model access. A resume grades again once that fault is
  fixed.

## What an AI draft holds

- **An AI draft holds every output a call produced**: the setting, the
  documents with their planted facts, each query with its key, and each key
  site's verdict. An extraction AI draft holds the schema, and each
  document's key and spans, in place of the planted facts and the queries.
  Its id is the writing id, as a problem's draft's is.
- **The slices, the candidates and the split are not in the AI draft.** Code
  derives each of them from the stored outputs and the seed, so a resume
  derives them again without a call.
- **The AI draft holds the server's gradings once the grading step answered.**
  A draft that names a hosted model also holds the live calls until landing.
  The gate reads the gradings, and a gate rejection is readable on the AI draft
  afterwards.
- **The AI draft is its own table, `ai_drafts`, beside `drafts`.** A problem's
  draft holds a statement and solutions, and an AI draft holds a corpus and
  queries. One table carrying both would leave half its columns empty on
  every row.

## The site outcomes and the call log

- **Each AI site leaves an `AISiteOutcome` in `ai_site_outcomes`**, one per
  site per writing, citing the site's last call and counting its calls. The
  record is written once the AI draft lands or is rejected, and names the
  landed task.
- **The AI site outcome is a table of its own, beside `site_outcomes`.** A
  problem's site outcome carries the mutation loop's and the search's
  counters, which no AI site has. Its `CallSite` enum also names the problem
  draft's call columns, the replay's `--only` flag and an author page's
  response, so three AI sites added there would reach all three.
- **A dropped case is counted on the key site's record**, since only a key
  disagreement drops a case.
  The draft's own gates, `no_value`, `too_few` and `not_separated`, sit on
  the AI draft, since no site's answer decided them.
- **The call log is reused unchanged.** Each call carries its provenance, as
  `../calls.md` gives.

## The commands

- **A resume is `ai-task generate --resume`**, over every held AI draft. It
  takes the step after the state the AI draft reached, so a draft held at the
  grading re-pays no call.
- **Deferred: re-asking a site whose configuration or prompt hash moved.** A
  problem's resume does it, and an AI draft stores each call's id, from which
  the comparison can be read. The first held AI drafts show whether a moved
  prompt is common enough to need it.
- **The AI drafts are listed by `ai-task generate --drafts`**, each named by
  its state, its live cases and its gate or the reason it is held.

# Planted faults

A fix task serves a working system holding one planted fault, and grades the
learner's fix on the task's hidden set. [`README.md`](README.md) names the
activity kind. This file gives the component the fault is planted in, the
record that stores a fault, and how a fix is served and graded.

## The working component

- **A fault is planted in the working component, a third fixed component per
  kind.** The working component is written apart from the reference
  component. A fix serves the code it asks the learner to fix, and
  `../ai-task-grading.md` keeps the reference component's code unserved.
- **Retrieval's working component chunks with overlap, and ranks by vector
  similarity plus the share of the query's words each chunk holds.** It has
  no reranker and no BM25 weighting, so the reference component's own choices
  stay unserved.
- **The working component is `content/ai-tasks/<kind>/working.py`, and each
  variant is a file in `variants/` beside it.** The file's name is the
  variant's name. `FAULTS` in `src/climb/ai_tasks/plant.py` names the slice
  each variant's fault was planted to fail.
- **Retrieval's first variant is `no_overlap`: the working component with
  its stride set to its chunk size.** A fact crossing a chunk boundary then
  sits whole in no chunk, so the variant fails `split`. This is spine step 6
  in [`patterns.md`](patterns.md).
- **The fixed working component passes every task of its kind.** A learner
  who fixed it holds a passing retriever for the build task, spine step 7,
  and for that step's readiness retests. The kind carries this, since any fix
  serves a system one change from passing. The readiness sitting that serves
  a build decides whether a retest refuses a component this file served.

## The variant record

- **An `AITaskVariant` stores one variant on one landed task**: its name, its
  code, the clean form's code, the slice its fault fails, and both forms'
  hidden score and slice scores. It is product data, append-only, and one per
  task and name.
- **A variant is stored only when its fault shows on the task.** The clean
  form must pass: the bar and every floor. The variant must fall under the
  floor of its slice. A fault the task's cases do not catch would be fixed by
  submitting the variant unchanged.
- **The fault fails its slice's floor, and need not fail the bar.** On the
  retrieval sample, `split` holds 12 of the 84 hidden cases. The variant
  scored 0.929 against a bar of 0.87, and failed the task on `split` alone.
- **`climb ai-task plant` grades both forms on each live task lacking the
  variant.** It sends the stored task and both forms to the server's `climb
  ai-task grade` under `CLIMB_GRADER`, or grades on the laptop's models under
  `CLIMB_HARNESS_MODELS`, as `climb ai-task measure` does. A refused variant
  stores nothing, so the next run grades it again.
- **The corpus copy carries each variant**, including one planted on a task
  the deployed store already holds.

## Serving the fix

- **A fix is an AI sitting of its own, naming its variant.** A learner may
  hold one open build sitting and one open fix sitting on the same task. The
  listing names each fix as its own row.
- **The editor opens on the variant's code.** The clean form's code is never
  served.
- **The slice the fault failed is named after the first hidden grading that
  answered.** Named before, the slice would tell the learner where to look.
  The page shows the variant's score on that slice beside the learner's.
- **A fix passes as the task's build does**: the hidden score reaches the
  bar, and every slice reaches its floor. Step 6 of the readiness bar reads
  that pass, since the fault's slice is one of the floors.
- **The working component declares no stage.** A hidden grading of a fix
  would otherwise name a stage the learner was handed as not earning its
  place. A fix asks no design decision for the same reason: the learner did
  not choose the stages.

Measured on the retrieval sample in `content/ai-tasks/retrieval/`, 84 hidden
cases, on the author's laptop.

| Component, hidden set | Score | typical | paraphrase | identifier | distractor | split |
|---|---|---|---|---|---|---|
| working | 0.964 | 1.0 | 0.958 | 0.833 | 1.0 | 1.0 |
| `no_overlap` | 0.929 | 1.0 | 0.958 | 0.833 | 1.0 | 0.75 |

A keyword weight of 0.3 left `paraphrase` under its floor in the working
component, and 0.2 let `no_overlap` clear `split`. At 0.15 the two forms
differ on `split` alone.

On the three landed retrieval tasks, graded on the author's laptop, the
working component passed each one and `no_overlap` failed `split` on each
one. The variant also fell under the bar on two of the three tasks.

| Task | Bar | `split` floor | Working | `no_overlap` | Working, `split` | `no_overlap`, `split` |
|---|---|---|---|---|---|---|
| `0c31c5` | 0.89 | 0.82 | 0.947 | 0.857 | 0.963 | 0.611 |
| `7a9807` | 0.84 | 0.79 | 0.942 | 0.860 | 0.982 | 0.636 |
| `c91039` | 0.88 | 0.80 | 0.925 | 0.871 | 0.887 | 0.698 |

## Deferred

- Variants written by a model, as the term variant names them. The first is
  written by hand, and the gate above would admit a model's as it does.
- Naming the faulty line once the sitting ends. The first fixes show whether
  the slice alone leaves a learner stuck.

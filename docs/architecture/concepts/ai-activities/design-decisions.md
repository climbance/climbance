# Runnable design decisions

A runnable design decision asks a learner to choose between two stated
designs, and to predict each design's score and cost, before the build is
graded. [`README.md`](README.md) names the activity kind. This file gives the
first decision, whether to rerank, as it is measured, served and scored.

## The designs and their measure

- **The two designs are the task's reference component, with one stage kept
  and with that stage removed.** The removed stage is replaced by its
  identity, as the ablation in [`README.md`](README.md) replaces it. A
  retrieval task decides `rerank`, so its designs are `rerank` and `none`.
- **Each design is measured on the hidden set, by the harness.** An
  `AIDecisionMeasure` stores both scores, both costs and the 95% paired
  interval on each case's score, removed minus kept. The record is product
  data, append-only, and one per task and stage.
- **The cost is the mean model inputs per hidden case**: texts embedded plus
  documents reranked, as the ablation counts them. The unit stays model
  inputs after the token budget: the learner's predictions were made in it,
  and the grading counts tokens beside it.
- **The key is the measured winner.** The kept design wins only when the
  score's interval lies wholly below 0, so removing the stage drops the score
  beyond the noise. Otherwise the removed design wins, since it is cheaper.
  This is the rule a stage earns its place by, read on the score alone. The
  winner is stored with the measure, so a later rule moves no key.
- **The measure is taken once the task lands.** The landing grades the
  stored reference with the stage kept and removed, on the server as its
  other gradings are. A measure that fails leaves the task without a key, and
  the task then offers no decision.
- **`climb ai-task measure` measures each live task with no key.** It sends
  the stored task and its reference to the server's `climb ai-task grade`,
  under `CLIMB_GRADER`, or grades on the laptop's models under
  `CLIMB_HARNESS_MODELS`. The corpus copy carries each key, including the key
  of a task the deployed store already holds.

## Serving the decision

- **The decision is taken inside the AI sitting, before its first hidden
  grading.** A hidden grading runs the ablation of the learner's own stages,
  and that result would show whether the stage pays. A hidden grading is
  refused until the decision is taken. A visible run is not.
- **The decision is taken once per sitting.** An `AIDecision` stores the
  learner's choice and four predictions: each design's score and its model
  inputs per query. The record is private log data, append-only.
- **The measured winner is shown when the sitting ends**, beside the
  reference component's scores. While the sitting runs, the learner's build
  is graded without the key, so the build's stages still test the judgement.
- **Each prediction's error is shown beside the measurement.** A score's
  error is the prediction minus the measured score. A cost's error is the
  ratio of the prediction to the measured cost, since an engineer estimates a
  cost to an order.

Measured on the retrieval sample in `content/ai-tasks/retrieval/`, the
reference scored 0.940 at 21 inputs per query, and 0.976 at 1 input without
`rerank`. The interval was −0.004 to +0.076, so `none` wins there.

## Deferred

- The error a prediction must stay within to count as right, per quantity.
  The first answered decisions set it, as they set the estimate drill's
  factor.
- The stated budget per query the designs are chosen under. It waits for a
  task landed with a token budget, since the three landed tasks name none.
- The readiness sitting of spine step 8, which fails on a wrong winner. It
  waits for the readiness sitting itself.

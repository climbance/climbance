# The landing gate

The gate an AI draft passes to land as an AI task. It reads the server's
gradings of the reference component and the baseline component, sets the bar
and the floors between them, and rejects an AI draft whose two components it
cannot separate. `../../concepts/ai-task-grading.md` gives what the bar and a
floor mean to a learner's submission.

## The gradings it reads

- **The server grades each component twice on the visible set and twice on the
  hidden set.** Each grading is an `AIGrading`, as a learner's is, and the
  harness's launch is the same.
- **The two gradings of each component on each set must be identical**, score
  for score and token for token. A pair that differs holds the AI draft, as
  `states.md` gives. A pair that agrees shows the regrade rule of
  `../../concepts/ai-task-grading.md` holds on this dataset.
- **A task naming a hosted model has each second grading replay the first's
  recordings.** A hosted model at temperature zero is not strictly
  deterministic, so two live gradings may differ while the harness holds. A
  replay that differs from its live grading shows a fault in the harness.
- **The server's reply carries the live gradings' recordings.** Landing stores
  each one as a `ModelRecording` naming the task, so a later regrade of a fixed
  component replays rather than calls.
- **The gate reads the hidden set alone.** The visible set's gradings are
  stored for the learner to compare against, and decide nothing. A gate that
  read the visible set would land a task whose separation the hidden set never
  showed.

## The half-width

- **The half-width is the 95% Wilson half-width of a proportion**, at the
  number of cases scored and at the threshold being set. Recall at 5 over one
  relevant document is a proportion of cases, so the binomial interval applies.
- **A metric whose case scores lie between 0 and 1 takes the same
  half-width**, such as field F1. A score in that range with mean p has a
  variance of at most p(1 − p), by the Bhatia–Davis inequality. The binomial
  half-width therefore bounds the score's half-width from above, and the gate
  errs toward rejecting.
- **The whole hidden set and each slice have a half-width of their own.** A
  slice holds fewer cases, so its half-width is wider, and its floor needs the
  wider margin.

## Setting the bar and the floors

- **The bar is the midpoint of the two components' hidden scores.** The bar
  then keeps the same distance from each component.
- **A slice's floor is the midpoint of the two components' scores on that
  slice, where the reference leads there by two half-widths or more.** The
  baseline then fails that floor by a margin, as it fails the bar.
- **A slice the reference does not lead by two half-widths gets a floor below
  both scores**: the lower score less one half-width. The slice does not
  separate the two components, so its floor guards against a component
  collapsing on it, and fails neither fixed component.
- **The bar and each floor are rounded down to two decimals**, so a stored
  threshold is never a float a reader has to compare to its last digit.

## The gates

- **`not_separated`**: the reference's hidden score leads the baseline's by
  less than two half-widths, or no slice's scores do. Each margin from the bar
  would then be under one half-width, and luck could decide a pass.
- **The bar and the floors are set so the margins decide alone.** Once both
  margins hold, the reference clears the bar and every floor, and the baseline
  fails the bar and at least one floor, by construction.
- **`over_budget`**: some case's tokens under the reference exceed the token
  budget, or the reference's indexing pass exceeds the index budget, on
  either set. The budget is the author's setting for the task, and a
  reference over it shows the budget cannot be met by a component written to
  the interface. The gate is read before `not_separated`.
- **A rejected AI draft is terminal.** Each gate says the dataset or the
  budget is wrong for the fixed components, and the fixed components do not
  change between two runs of the gate.

## Watch: a dataset fitted to the reference

- **A dataset kept because the fixed reference passes it can fit that
  reference's quirks.** The key site drops a case whose key is ambiguous, but
  no step drops a case the reference answers for a reason other than the
  pattern. The gate reads the hidden set, and the margin guards against luck,
  not against that fit.
- **The check against that fit is deferred to the first landed tasks.** A
  second component written to the pattern, graded on the same hidden sets,
  shows whether a correct component other than the reference clears the bar.

## Landing

- **Landing stores the task, its cases with their sets and slices, both
  components' code, their eight gradings, the bar, the floors and the seed
  together**, in one transaction on the local store. The site outcomes of the
  writing name the landed task.
- **The AI draft names the task it landed as.** A crash between landing and
  clearing then leaves an AI draft the next run clears, rather than one it
  would land a second time.
- **The model configuration the server graded under is stored on the task**:
  the local models' pins and, where the task names one, the hosted model's
  pin.

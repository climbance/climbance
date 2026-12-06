# AI sitting

A learner's sitting on one AI task at the desk. The engine serves the task
without its hidden set, and grades the learner's component on the visible set
or the hidden set. Once the sitting ends, it shows the reference component's
scores.
`../concepts/ai-task-grading.md` gives the AI task record and how the harness
grades a component. `../web-app/pages/practice/ai-task/README.md` gives the
page.

## The records

- **An `AISitting` is one learner on one AI task.** It holds the task, when it
  started, when it ended, and the number of hidden gradings it allows. The
  record is revised once, when the sitting ends.
- **A fix's sitting names its variant.** A learner holds at most one open
  sitting per task and variant, so a build and a fix of one task run apart.
  `../concepts/ai-activities/planted-faults.md` gives the fix.
- **The allowed number is stored on the sitting.** A later change to the
  number then moves no sitting already open.
- **An `AIAttempt` is one submission**: its learner, its task, its sitting,
  its code, when it was submitted, and the set the learner asked to be graded
  on. It is append-only.
- **An `AIAttemptGrading` is one harness run of one AI attempt on one set**:
  the score, each slice's score, the slices under their floors, and whether it
  passed. A landing's grading of a fixed component is an `AIGrading`, which is
  product data. An AI attempt's grading is private, so the two are kept in
  separate tables.
- **A visible grading stores each case's answer and score** in
  `ai_attempt_case_results`. A hidden grading stores none.
- **A hidden grading stores the ablation of each declared stage** in
  `ai_attempt_ablations`: the stage, the score without it, the 95% interval on
  each change, and whether it earned its place. A visible grading runs no
  ablation. `../concepts/ai-activities/README.md` gives the rule.
- **An `AIDecision` is the learner's answer to the task's design decision**:
  the choice and each design's predicted score and cost.
  `../concepts/ai-activities/design-decisions.md` gives it.
- **A `ModelRecording` is one hosted generation call an AI attempt's grading
  made.** A regrade of the attempt replays it, as `../sandbox/generation.md`
  gives.
- **The sitting, the attempts, their gradings and their recordings are
  private log data.** They are exported and erased with the rest of the
  user's log, as `../concepts/log-records.md` gives.

## Serving the task

- **Opening the task reads the learner's open sitting on it, or starts one.**
  A learner holds at most one open sitting per task, so a reload reaches the
  same sitting and spends nothing.
- **The task listing names each task's open sitting and how many attempts it
  holds.** Opening the page starts a sitting, so an open sitting with no
  attempt is a page view. The AI Engineering overview reads the count to tell
  unfinished work from a visit. The listing also carries the task's bar, so a
  learner reads the best hidden score against the score it needs.
- **The served task carries the setting, the documents, the metric, the bar,
  each slice's floor and the visible cases.** The learner reads every visible
  case's input and expected answer.
- **The hidden set is served as a count of cases per slice.** No response
  carries a hidden case's input or expected answer, and a hidden grading names
  no case.
- **A fix's starter is its variant's code.** A build's starter is a stub of
  the interface.
- **The fixed components' code is never served.** The reference component's
  hidden scores from landing are shown once the sitting ends.

## Grading

- **A submission names its set: `visible` or `hidden`.** The visible set can be
  run without limit. Each hidden grading spends one of the sitting's allowed
  hidden gradings.
- **The API grades after its response, and the page reads the sitting until
  the grading lands.** At landing, a reference component's hidden grading took
  about 2.5 minutes and a baseline's about 20 seconds. A request held open
  that long would outlast the proxy's and the browser's patience.
- **A sitting grades one submission at a time.** The broker admits one run at
  a time, so a second submission from the same learner would only wait behind
  the first.
- **A grading still unanswered 45 minutes after its submission is lost.** The
  process running it was restarted. A lost grading neither blocks the next
  submission nor spends a hidden grading. A hidden grading is one run and one
  per removed stage, at most four runs. Forty-five minutes is the harness's
  10-minute cap on each of the four, with a margin.
- **A grading still queued past the 45 minutes is dropped unrun.** The API
  grades one submission at a time on a thread of its own, as `README.md` gives
  under Routes that wait. The sitting already reads a grading that old as lost
  and takes the next submission, so grading it late would spend a hidden
  grading the page showed as free.
- **The component's own failure is a score.** An exception in `index`, or a
  driver that never answers, scores every case wrong and spends the grading.
- **A run the engine failed to answer is a fault, and spends nothing.** The
  broker or the model server being unreachable says nothing about the
  component. The grading is stored with its `fault`, so the page shows it.
- **A task with a measured design decision refuses a hidden grading until
  the decision is taken.** The decision is taken once, before the first
  hidden grading, and its measured winner is shown when the sitting ends.
- **The sitting ends at its last hidden grading, or when the learner ends it.**
  The reference component's scores are shown from then on, so a learner who
  passed on the first hidden grading need not spend the others.
- **An engine naming no model server refuses a submission with 503.** The API
  names the model server in `CLIMB_HARNESS_MODELS` and the broker in
  `CLIMB_BROKER`. Without a broker the harness runs the driver in a local
  subprocess, as on the laptop.

## The number of hidden gradings

- **A practice sitting allows 3 hidden gradings, until the first sittings set
  the number.** One grading would turn a slip into a failed sitting. Unlimited
  gradings would let a learner fit the hidden set by trial, since each grading
  names the slices under their floors.

## Deferred

- The reference component's stages beside the learner's. Landing runs no
  ablation yet, so an ended sitting shows the reference's scores alone.
- A queue for AI gradings apart from the problems' runs. A hidden grading holds
  the broker for minutes, and the first sittings measure how often that delays
  a problem's run.
- The readiness sitting, which allows one hidden grading under a time limit,
  as `../concepts/ai-activities/readiness-bar.md` gives.

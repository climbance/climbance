# Seam rules

A seam is a hand-off between two features: one feature stores a row, and
another feature reads that row later. The journeys in `../journeys/` name each
hand-off in the table closing each page, under the heading `What each step
stores, and what reads it`. A broken seam shows no error on any page. The
reading feature serves a stale or wrong answer instead.

Each rule below names a set of rows that should be empty unless the rule
documents retained history. A breaking row is one place where the reading
feature misreads what the writing feature stored.
The rules read the store alone and write nothing, so they can run on prod.

- **Each rule has an id**, the first column of its table. `climb seams`
  lists the breaking rows under each id, as `../cli/seam-checks.md` gives.
- **A rule on work the author runs by hand waits for the grace period, seven
  days.** `climb diagnose attempts`, `climb claim attempts`, `climb match` and
  `difficulty judge` run on no schedule. A row younger than the grace period
  is not yet late.
- **A rule names a derived reading only through the fold the engine already
  runs.** A card state, mastery and a question state are derived from the log
  on every read, so no stored copy can disagree with the log. A rule over one
  of them names the stored inputs that make the fold answer wrong.
- **Each hand-off is ordered by the journey that names it first.** A
  hand-off several journeys name has one rule.
- **A hand-off a check constraint already holds has no rule.** The database
  refuses the breaking row when it is written, so no stored row can break it.

## The sitting

Written by `sitting`, `submission`, `attempt-log`, `attempt-claims` and
`self-labels`, in `../journeys/sitting.md` and `../journeys/cold-sitting.md`.

| Rule | Rows that break it | Reader that misreads them |
|---|---|---|
| `attempt-off-sitting` | An attempt whose sitting belongs to another user or another problem | `mastery` and `rating`, which score each sitting from its attempts |
| `attempt-after-end` | An attempt finished after its sitting's `ended_at` | `rating`, which counts an ended sitting as one game |
| `attempt-unverified` | An attempt with code and no attempt verification | `card-states`, for solved rungs; the board's counts |
| `solved-against-cases` | An attempt whose `solved` disagrees with its verification: solved with a case not passed, or unsolved with every case passed | `mastery`, `template-schedule` and `card-states`, which read `solved` alone |
| `label-against-verdict` | A self-label of `speed` or `none` on an unsolved attempt, or of `gap`, `rust` or `syntax` on a solved one | `card-states`, for a lapse; `mastery`, for the execution score |
| `claim-outside-vocabulary` | An attempt claim naming a technique the vocabulary lacks | the board and `mastery`, which credit only the vocabulary's techniques |
| `cold-on-seen-problem` | A cold sitting on a problem the same user held a sitting or an attempt on before it | `rating`, which reads each cold game as the user's first meeting with the problem |
| `cold-paused` | A pause on a cold sitting | `rating` and `mastery`, which read a cold sitting's time as unpaused |
| `unclaimed-attempt` | An attempt with code and no attempt claim, past the grace period | `mastery`, which falls back to the problem's techniques where `climb claim attempts` should have read the code |

## The failure and the next pick

Written by `self-labels`, `diagnoser` and `predictions`, in
`../journeys/failure-diagnosed.md`.

| Rule | Rows that break it | Reader that misreads them |
|---|---|---|
| `failure-undiagnosed` | A failed attempt with code and no diagnosis, past the grace period | `card-states`, which lapses the card where no label stands; `climb diagnose score` |
| `diagnosis-unmeasured` | An unlabelled failed attempt with diagnoses, none written at the baseline prompt by a configuration `MEASURED` in `climb.diagnoser` names | `card-states`, which ignores the diagnosis and lapses the card as if none were written |
| `diagnosis-after-pick` | A `slip` diagnosis on an unlabelled failed attempt, where the user opened a pick on the problem's target template between the attempt and the diagnosis | `pick`, which aimed a recall at a form the diagnosis says the user held |
| `prediction-without-act` | A prediction older than a day with no act of its kind after it: no recall attempt of its template, no sitting on its problem, no card run of its card | the calibration of each prediction against its act's outcome |

## Cards and recall

Written by `card-runs`, `recall`, `short-exercises`, the seed, the matcher
and `climb judge build` and `climb fill build`, in
`../journeys/cards-and-recall.md`.

| Rule | Rows that break it | Reader that misreads them |
|---|---|---|
| `card-without-subtopic` | A card whose technique no live subtopic of its primary module names | the card's page, which links no subtopic; mastery's knowledge part, which reads no question |
| `technique-without-questions` | A card whose technique's live subtopics hold no live question | mastery's knowledge part, which no queue's answer can move |
| `core-template-without-rung` | A core code template no live problem's solution has a template match for | the ladder, which then asks no rung of that form, so the card consolidates without it |
| `probe-retired` | A card run's historical probe assignment on a retired problem | `pick` skips the problem and `card-states` applies the retirement rule in [`card-runs.md`](../api/card-runs.md). The count retains these assignments. |
| `item-stale-form` | A served judgement item or key-line item whose `form_digest` differs from its template's current code | `short-exercises`, which serves a form the card no longer holds; the diagnoser's labelled mutants |

The released `algo` module covers 13 subtopics. Its knowledge coverage
omits `backtracking`, `bellman-ford`, `binary-search-tree`, `bitmask-dp`,
`digit-dp`, `dijkstra`, `dp-knapsack-01`, `greedy`, `interval-dp`,
`monotonic-stack`, `sequence-dp`, `topological-sort`, `tree-dp` and
`union-find`.

The cards still serve practice. Their pages have no subtopic link, and
mastery has no question answers to read for their techniques. The rules
`card-without-subtopic` and `technique-without-questions` report these 14
cards so later releases can measure the remaining coverage gap.

## The corpus

Written by `climb generate`, the difficulty judge and `climb problem`, in
`../journeys/author-review.md`. The learner journeys read each row.

| Rule | Rows that break it | Reader that misreads them |
|---|---|---|
| `problem-incomplete` | A served problem missing a canonical, a reference, a test case, or a verification of its canonical | `runner`, which judges against the cases; the ladder, which reads the canonical's matches |
| `canonical-unmatched` | A served problem's canonical with no template match, by the generator, the matcher or by hand | the ladder, which leaves the problem off every card |
| `problem-unrated` | A served problem with no difficulty rating, past the grace period | `rating` and `mastery`, which read the standing score; the cold panel, which serves rated problems alone |
| `request-unanswered` | A retirement request on a served problem with no keep after it, past the grace period | the author inbox, which lists the request as waiting |

## The knowledge log

Written by `knowledge-sync` into `knowledge-log`, and by the seed, in
`../journeys/first-run.md`, `../journeys/knowledge-queue.md` and
`../journeys/exam-and-certification.md`.

| Rule | Rows that break it | Reader that misreads them |
|---|---|---|
| `test-without-stint` | An answer measuring `baseline` or `placement` older than a day, with no stint of that test on its topic by the same user | `baseline-tests` and `placement`, which offer the test again |
| `delayed-without-baseline` | An answer measuring `delayed` on a topic where the same user holds no baseline answer | `baseline-tests`, which has no score to take the learning gain from |
| `question-lesson-missing` | A live question naming a lesson that no live lesson of its module is | `queues`, which holds the question until a lesson nobody can read is marked read |
| `focus-retired` | A user's standing focus naming a retired module, topic or subtopic | `queues`, which aims the next queue at content it no longer serves |
| `order-unknown-module` | A user's latest module order naming a module id the store does not hold, or holds retired | the historical order record in sync and export |
| `exam-outside-module` | A certification exam naming a topic of another module than the exam's | `certifications`, which reads the exam condition by its module and its topic |

## The AI task and the account

Written by `ai-sitting` and `runner`, in `../journeys/ai-task-sitting.md`,
and by `sign-in`, in `../journeys/account.md`.

| Rule | Rows that break it | Reader that misreads them |
|---|---|---|
| `ai-attempt-ungraded` | An AI attempt older than an hour with no AI attempt grading | the sitting's page, which waits on the grading forever |
| `ai-hidden-overspent` | An AI sitting holding more hidden gradings than it allows, or open with none left | `ai-sitting`, which ends the sitting at its last hidden grading |
| `ai-task-without-reference` | A landed AI task with no hidden grading of its reference component | the ended sitting's page, which shows the reference's scores beside the learner's |
| `account-unpruned` | An account `climb log prune` would have deleted a day ago, still stored | the signed-in devices, which list its sessions; the prune's daily timer, which has stopped |

## Hand-offs no rule reads

These hand-offs cross two features, and the store cannot show them broken.

- **The device's copy and its outbox, in `first-run.md` and
  `phone-offline.md`, live on the device.** The store holds only the lines a
  sync delivered, so an answer stuck in an outbox leaves no row.
- **A line the sync refused stores nothing.** The client error report goes to
  the API's log, which the operator reads for its 14 days.
- **A run fault, a feedback note and an author inbox row are read whole.**
  `submission` counts every run fault against the caps, and the inbox lists
  every note, so no row can be read wrong.
- **A setting change, a limit raise and a module status change are read as
  the latest row.** The reader takes the latest value whatever it is, so no
  second row can contradict it.
- **A lesson mark, a stint and a prediction's settings are read by their own
  feature alone.** The summary, the lessons page and the export read them, so
  no second feature depends on them.
- **`climb module reverify` and `climb seed` write files and content tables
  that `climb module check` and the seed's own validation already hold to
  their rules.** A seam rule would repeat those checks.
- **A card state, a met card and mastery have no stored value**, as the
  opening section gives. The rules over their inputs are
  `label-against-verdict`, `diagnosis-unmeasured`, `failure-undiagnosed` and
  `core-template-without-rung`.
- **A cold sitting's time limit, a problem's target and a retirement's reason
  are held by check constraints.** A cold sitting carries a limit and no
  other sitting does. A problem names one target. A retired problem names its
  reason.
- **A signed-out or deleted account leaves no row to read.** The foreign keys
  to `users` refuse a row of a deleted user.

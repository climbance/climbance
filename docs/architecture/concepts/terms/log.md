# Log terms

Words this project gives its own meaning for one user's log: attempts,
sittings, claims, labels, card runs, recalls and mastery. Every file in
`docs/architecture/` uses them without redefining them.

## Sittings and attempts

- **Attempt**: a user's solution to a problem, successful or failed.
- **Attempt verification**: executing an attempt's code against its problem's
  cases. An `AttemptVerification` record stores one run, and is private to the
  user where a solution's `Verification` is product data.
- **Verdict**: the result an attempt shows its user: solved or not solved,
  with the count of cases passed. Its outcome is its severest case's: crashed,
  then wrong, then timed out, then passed.
- **Sitting**: one stretch of work on one problem, holding its submissions
  and test runs. A regular sitting is derived from the log, split by a gap or
  a timer start, as `../../api/sitting.md` gives. A cold or an assisted
  sitting is a stored record, and its attempts carry its id.
- **Timer**: the stored record of timed practice on one problem, started and
  stopped by the user. A submission while it runs carries its id and the
  time to solve.
- **Pause**: an interval a timer is stopped for. The elapsed time a timer
  reports excludes every pause.
- **Cold sitting**: a sitting served with no title, technique, card or
  difficulty shown, under a time limit and with no pause. Its outcome is
  solved or not solved, and the measured rating reads it, as
  `../../api/rating.md` gives.
- **Time limit**: the longest a cold sitting runs, from serving. Stored as
  `time_limit_sec` on the sitting. Distinct from the cap, which limits a
  case's `solve` calls.
- **Drill loop**: the practice flow: pick a technique and a problem, read the
  card, solve, then answer the claim and the label.
## Test runs

- **Samples**: a problem's first three cases, in the order they were
  appended. A test run starts from them.
- **Test run**: a sitting's code run on at most eight cases the user chose,
  minting no attempt. A `TestRun` record stores one.
- **Own case**: a test run's case whose arguments the user typed or edited.
  The problem's reference solution computes its expected value.
## Faults, requests and feedback

- **Run fault**: a user's run the sandbox answered no result for, stored so
  the run caps count it.
- **Retirement request**: a user's request that a problem be retired, naming
  a retirement reason and a note. The author reads it and retires the problem
  by hand.
- **Feedback**: a user's note to the author about the engine, naming the
  client and the page it was sent from. The author reads it with `climb
  feedback`.

## Claims

- **Claim**: a record naming the techniques a piece of code used, by a named
  writer. Latest wins, and the user's stands over the classifier's.
- **Attempt claim**: a claim about the user's own attempt. Private, and what
  the board counts.
- **Classifier**: the model call reading an attempt's or a solution's code for
  the techniques it used. As a `source` value on any record, `classifier` means
  a model wrote it, whichever call.
- **Decline**: a claim stating that none of the candidates apply. Distinct
  from an empty claim, which answers nothing.
- **Fallback**: the problem's own techniques, answering an attempt no claim
  covers.
- **Eval set**: the hand-claimed attempts a classifier configuration is
  scored against.
- **Adjudication**: resolving each divergence between the user's blind claims
  and a frontier model's claims, by editing the criterion or the claim.

## Labels and diagnoses

- **Labelled mutant**: a mutant of a template's form, read from a flawed
  judgement item or a key-line item's wrong choice, labelled `rust` and named
  by its operator. The diagnosis call is scored against the labelled mutants.
- **Slip mutant**: a canonical of a problem written for a template, with one
  change on a line outside the template's form, labelled `syntax`. The
  diagnosis call is scored against the slip mutants as against the labelled
  mutants.
- **Self-label**: the user's own verdict on why an attempt went the way it
  did.
- **Diagnosis**: the machine's verdict on why an attempt failed, naming a
  cause. A `Diagnosis` record stores it.
- **Diagnosis call**: the model call reading a failed attempt or a labelled
  mutant and naming its cause.
- **Tool**: a piece of evidence the diagnosis call is given beyond its
  baseline, such as the first case the solution failed. Each is scored by the
  difference it makes.
- **Mutant diagnosis**: the diagnosis call's verdict on a labelled mutant. A
  `MutantDiagnosis` record stores it, keyed to the mutant.
- **Cause**: where a diagnosis places the fault: `slip`, outside the form the
  solver held, or `form`, in the form itself.
- **Failure mode**: why an attempt went the way it did, as one of five words a
  self-label names. `speed` is the time the solver took,
  and `rust` a form the solver held and did not reach. `gap` is a form the
  solver did not hold, `syntax` a slip in code the solver could have written
  correctly, and `none` an attempt that went the way it should.

## Card runs and the pick

- **Card run**: the record that a card was started, and of its probes.
- **Pick**: the one problem or recall the board serves, read from FSRS,
  mastery and the cards' states.
- **Offer**: one act the pick's order holds for the user: a recall, a sitting
  or a card's start. The pick is the first offer, and the board lists the
  next ones under it.
- **Prediction**: what a pick expected as the user took it, from FSRS and from
  mastery, each with the settings that made it. A `Prediction` record stores
  one.
- **In flight**: a card acquiring, or consolidating with its spaced check open
  or owed. The pick offers a new card only while fewer than two are in flight.
- **Card state**: how far one user's study of one card has gone: not started,
  acquiring, consolidating, graduated or lapsed. Derived from the log, never
  stored.
- **Acquiring**: the card state of a started card with a required rung not
  solved since the run began.
- **Consolidating**: the card state once every required rung is solved, until
  the card graduates.
- **Graduated**: the card state once the graduation rule held, until a lapse.
  A graduated card is done.
- **Lapsed**: the card state of a graduated card one of whose templates has
  since had a review rated Again by a failure that missed the form.
- **Card step**: a started card's place on the way to graduation, as both
  clients show it: Learn, Wait, Check or Kept. Derived from the card's status.

## Recall and short exercises

- **Recall attempt**: one template reproduced from memory, with the hints
  taken.
- **Recall probability**: FSRS's retrievability of one template for one user
  at a moment, read from the replay of its reviews.
- **Spaced check**: the recall a consolidating card's template waits for. It
  opens and falls owed at two recall probabilities, as
  `../../api/template-schedule.md` gives.
- **Short exercise**: a question about code answered in seconds with no
  typing, such as judging a solution. Each kind is a record kind of its own.
- **Judgement item**: a template's form, clean or carrying one mutant that
  fails a case, served by the judging exercise. Product data.
- **Judgement**: one user's answer to a judgement item: clean or flawed, and
  the tapped line where flawed.
- **Key-line item**: a template's form with one line blanked, and the choices
  for that line: the form's own line and mutants of it that fail a case,
  served by the key-line exercise. Product data.
- **Fill**: one user's answer to a key-line item: the choice the user picked.
- **Review**: one check that a user still holds a template's form or a
  question's fact. An answer to a seen question is a review of it, and so is
  a template's recall attempt or a sitting written for the template.

## Mastery

- **Board**: the per-technique view of progress, derived from attempts and
  claims. Never stored.
- **Mastery**: how well a user knows one technique, read as the technique's
  ability. Computed from the log on every read, never stored.
- **Recognition**: seeing that a problem needs a technique when nobody named
  it. Counted from recognition drills alone, and no part of mastery.
- **Execution**: writing a correct solution once the technique is known.
- **Execution score**: one sitting's result as a number from 0 to 1, which
  the ability reads as a game result.
- **Knowledge**: recalling the facts a technique rests on. Counted from
  answers to the questions the technique carries, and no part of mastery.
- **Chance to solve** (chance): the probability that a user solves a problem
  of a given score in one technique under the conditions of a cold sitting.
  Read from the technique's ability on the contest scale, never stored.
- **Ability**: a user's skill in one technique as a rating on the contest
  scale, with its deviation, replayed from the user's sittings.
- **Practice gap** (gap): how much easier a practice sitting is than a cold
  sitting, in points on the contest scale. Fitted on cold sittings.
- **Recognition drill**: a problem shown without its technique, where the user
  describes the approach in words and runs no code.
- **Framing judge**: the model call grading a recognition drill's description
  against the problem's canonicals.

## Working with AI

- **Model-work item**: a model's code, claim or design, clean or carrying one
  proved flaw, answered by a tap or a choice. `../working-with-ai.md` gives
  the catalogue.
- **Growth claim**: a model-work item showing a problem's canonical, its
  naive solution and a claim about which fails first and at what size. The
  separating case decides it.
- **Output claim**: a model-work item stating what a Python snippet prints.
  Running the snippet refutes a wrong one.
- **Assistance**: how a model took part in a sitting: `fix`, `instruction`,
  `assisted` or `seeded`. A sitting with no model in it has none.
- **Fix sitting**: a sitting whose starter is a model's work with one proved
  flaw, which the user fixes. The bug exercise is one on algorithms.
- **Instruction exercise**: a sitting in which a model writes `solve` from the
  user's instruction alone, and the problem's cases judge the model's code.
- **Assisted sitting**: a sitting with a live assistant beside the editor.
- **Seeded sitting**: an assisted sitting in which one suggestion is a stored
  flaw, worded as the assistant's own.
- **Turn**: one message from the user and the assistant's reply. An
  `AssistantTurn` stores one.
- **Suggestion**: one code block of an assistant's reply.
- **Fate**: what became of a suggestion: `rejected`, `accepted`, `run` or
  `changed`. Derived from its events and the next submission, never stored.
- **Catch**: a seeded flaw absent from the first submission after the user
  inserted it.

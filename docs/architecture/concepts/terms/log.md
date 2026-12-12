# Log terms

Words this project gives its own meaning for one user's log: attempts,
sittings, claims, labels, card runs, recalls and mastery. Every file in
`docs/architecture/` uses them without redefining them.

## Sittings and attempts

- **Attempt**: a user's solution to a problem, successful or failed.
- **Attempt verification**: executing an attempt's code against its problem's
  cases. An `AttemptVerification` record stores one run, and is private to the
  user where a solution's `Verification` is product data.
- **Verdict**: the result shown for a submission. History gives the number
  of cases passed and, on failure, the first failing case's outcome.
- **Sitting**: one stretch of work on one problem, holding its submissions
  and test runs. A regular sitting is derived from the log, split by a gap or
  a timer start, as `../../api/sitting.md` gives. An assisted sitting
  is a stored record, and its attempts carry its id.
- **Timer**: a clock the learner starts for one problem. Submissions carry
  its id and elapsed time. The learner can stop it, and a solve stops it
  automatically.
- **Pause**: an interval a timer is stopped for. The elapsed time a timer
  reports excludes every pause.
- **Drill loop**: choosing a problem, testing and submitting a solution,
  then reviewing the verdict.

## Test runs

- **Samples**: a problem's first three cases, in the order they were
  appended. A test run starts from them.
- **Test run**: a sitting's code run on at most eight cases the user chose,
  minting no attempt. A `TestRun` record stores one.
- **Own case**: a test run's case whose arguments the user typed or edited.
  The problem's reference solution computes its expected value.

## Faults, requests and feedback

- **Run admission**: a start reserved against the user's
  [run caps](../../api/submission.md#the-run-caps) before execution.
- **Run fault**: a [record](../../api/run-faults.md) of a submission, test
  run or recall for which the sandbox returned no result.
- **Retirement request**: a user's request that a problem be retired, naming
  a retirement reason and a note. The author reads it and retires the problem
  by hand.
- **Feedback**: a user's note about the engine, including the client and
  page it came from. The author reads it in the inbox.

## Claims

- **Claim**: a record naming the techniques a piece of code used, by a named
  writer. Latest wins, and the user's stands over the classifier's.
- **Attempt claim**: a claim about the user's own attempt. Private, and what
  the board counts.
- **Classifier**: the model call reading an attempt's or a solution's code for
  the techniques it used. As a `source` value on any record, `classifier` means
  a model wrote it, whichever call.
- **Decline**: an explicit claim that none of the candidates applies.
- **Fallback**: crediting the problem's techniques when the
  [standing claim](../../api/attempt-claims.md#which-claim-stands) is absent
  or names no techniques.
- **Eval set**: the hand-claimed attempts a classifier configuration is
  scored against.
- **Adjudication**: resolving each divergence between the user's blind claims
  and a frontier model's claims, by editing the criterion or the claim.

## Labels

- **Self-label**: the user's own verdict on why an attempt went the way it
  did.
- **Failure mode**: one of the [five verdicts](../../api/self-labels.md)
  the solver can report, including `none` on an expected solve.

## Card runs and the pick

- **Card run**: the record that a card was started, and of its probes.
- **Offer**: a recall, a problem to solve or a card to start.
- **Pick**: the first offer in the [schedule](../../api/pick.md).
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
  since had a review rated Again.
- **Card step**: a started card's place on the way to graduation, as the web
  app shows it: Learn, Wait, Check or Kept. Derived from the card's status.

## Recall

- **Recall attempt**: one template reproduced from memory, with the hints
  taken.
- **Recall probability**: FSRS's retrievability of one template for one user
  at a moment, read from the replay of its reviews.
- **Spaced check**: the recall a consolidating card's template waits for. It
  opens and falls owed at two recall probabilities, as
  `../../api/template-schedule.md` gives.
- **Review**: one check that a user still holds a template's form or a
  question's fact. An answer to a seen question is a review of it, and so is
  a template's recall attempt or a sitting written for the template.

## Mastery

- **Board**: the engine's view of progress, derived from the log. The
  [Overview page](../../web-app/pages/practice/board/README.md) presents
  the pick and cards.
- **Mastery**: how well a user knows one technique, read as the technique's
  ability. Computed from the log on every read, never stored.
- **Recognition**: identifying a technique without being told which to
  use. [Mastery](../../api/mastery.md#recognition) explains the planned
  drill and framing judge.
- **Execution**: writing a correct solution once the technique is known.
- **Execution score**: one sitting's result as a number from 0 to 1, which
  the ability reads as a game result.
- **Knowledge**: recalling the facts a technique rests on. Counted from
  answers to the questions the technique carries, and no part of mastery.
- **Ability**: a user's skill in one technique as a rating on the contest
  scale, with its deviation, replayed from the user's sittings.
- **Practice gap** (gap): how much easier a practice sitting is than a
  contest, in points on the contest scale. `../../api/mastery.md` gives it.

## Working with AI

- **Assisted sitting**: a stored sitting with a live assistant beside the
  editor. Its `assistance` is `assisted`.
- **Turn**: a learner's message and the assistant's reply, if available.
- **Suggestion**: one code block in a reply.
- **Fate**: the [result](../../api/sitting.md#the-live-assistant) derived
  from a suggestion's events and the next submission.

[Planned exercises](../working-with-ai.md#planned-exercises) define the
other kinds of assistance and the model-work items.

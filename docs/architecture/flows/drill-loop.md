# Drill loop

Practice on a generated problem. The engine serves the statement, times the
practice where the user starts a timer, judges the submission, and records
what only the user can say.
`../web-app/pages/problems/problem/README.md` gives the page a sitting is
held on.

<!-- generated from model.toml by `just model-views`, never edited: the flow -->

```mermaid
sequenceDiagram
    participant learner as Learner
    participant web_app as Web app
    participant submission as Submission
    participant run_faults as Run faults
    participant sitting as Sitting
    participant database as Postgres
    participant runner as Runner
    participant problems as Problems
    participant broker as Broker
    participant sandbox as Sandbox
    participant attempt_log as Attempt log
    participant attempt_claims as Attempt claims
    participant self_labels as Self-labels
    participant pick as Pick
    participant template_schedule as Template schedule
    participant card_states as Card states
    participant mastery as Mastery
    participant predictions as Predictions
    learner->>web_app: practises in a browser [a web browser]
    web_app->>submission: submits code for the problem#59; runs it on the cases the user chose
    submission->>run_faults: counts recent runs against the caps
    submission->>sitting: reads the running timer
    sitting->>database: revises the timer and a stored sitting in place
    submission->>runner: runs the code against the problem's cases
    runner->>problems: reads the problem's cases
    problems->>database: reads the corpus
    runner->>broker: asks for one run: code, arguments, cap
    broker->>sandbox: starts one container per run, the run on standard input [docker run -i]
    submission->>attempt_log: appends the attempt and its verification
    attempt_log->>database: appends to the user's log
    web_app->>attempt_claims: names the techniques the code used
    attempt_claims->>database: appends each claim
    web_app->>self_labels: says why the attempt went as it did
    self_labels->>database: appends each label
    web_app->>pick: asks for the next item
    pick->>template_schedule: reads each template's FSRS state
    template_schedule->>attempt_log: replays each sitting's verdict as a review
    pick->>card_states: reads each card's state and next check
    card_states->>attempt_log: reads which rungs are solved
    pick->>mastery: reads each technique's mastery
    mastery->>attempt_log: scores execution per sitting
    mastery->>attempt_claims: credits the techniques an attempt used
    mastery->>self_labels: reads the failure mode
    pick->>predictions: stores what the pick expected
    predictions->>database: appends each prediction
```

<!-- end of the generated flow -->

1. The board, ordered by staleness. The user picks a technique. The
   technique's cards are linked from this step on.
2. Candidates for the technique, least recently attempted first, lowest solve
   rate breaking a tie. The user picks one.
3. Opening the problem serves its statement and mints nothing. A timer
   starts when the user presses Start timer.
4. The submission runs against the problem's own test cases, and the attempt is
   minted carrying the result, and the timer's id where a timer runs.
5. The learner can review any submission: on the web from the
   submission's tab, on the phone under the verdict or on an opened
   submission. A save records an
   attempt claim and any self-label the learner chose.

## 1. The board

- **The board offers every technique a served problem carries**, practised or
  not, and a technique never practised ranks stalest. A board of practised
  techniques alone opens the first sitting with nothing to pick.
- **Selection never schedules.** Ordering is a view. The user chooses what to
  drill, and the pick beside the lists is the schedule's offer, as
  `../api/pick.md` gives.
- **The card is offered, and no sitting requires it.** A user who holds the
  form solves straight away, and a user who does not reads the card first.
  Recognising a form with no card in view is a probe's test.

## 2. The candidates

- **A candidate is offered without its statement.** Opening the problem is
  the act that serves the statement, so the list stays a list of picks.

## 3. Opening the problem

- **No press stands between the pick and the statement.** A press that started
  the clock before the statement was shown made opening a problem a commitment,
  and the author avoided opening problems because of it.
- **Opening a problem records nothing.** A sitting is derived from the
  submissions and the test runs, as `../api/sitting.md` gives. A user can then
  read any number of statements before choosing one to solve.

### The clock

- **The user starts a timer, and practice is untimed until then.** Untimed
  practice is legitimate, and the page shows no clock for it.
- **The timer measures from its own start.** Reading done before the press is
  not counted, and the attempt carries the time the timer ran.
- **An attempt nobody timed stays untimed**, rather than carrying a duration
  reconstructed after the fact.
- **A running timer is paused, resumed and stopped by the user**, and the
  elapsed time the attempt carries excludes every pause. `../api/sitting.md`
  gives what the timer holds.
- **A paused timer leaves the page usable, and a submission is still taken.**
  A pause stops the timing, not the practice. The attempt carries the time the
  timer ran before the pause.
- **A hidden page leaves the timer as it is.** The timer is the user's to
  pause. An automatic pause on hiding resumed on a return the user may not
  have meant as practice, and a second rule about the clock was one more
  thing to learn.
- **A regular sitting has nothing to end.** A gap or a timer start begins the
  next one, as `../api/sitting.md` gives. A cold sitting ends at its End
  press or its limit.

### The editor

- **The editor proposes no name from the standard library.** The editor a
  sitting is typed into highlights syntax and indents. A solver offered
  `bisect_left` after three characters has recalled no form, and the sitting
  exists to measure recalling the form. The recall trainer in
  `recalling-a-template.md` holds the same rule.
- **The phone's keyboard offers the names the file already declares.** A
  variable, a parameter or a function the solver wrote is the solver's own
  word, and offering it back recalls no form. Retyping `nums` and `prefix` is
  the largest cost left on a phone's keys, where a physical keyboard makes it
  cheap. A name the file only imports is offered too, since typing the import
  was the recall.
- **The editor pairs a bracket or a quote as it is typed**, on the web and
  the phone alike. A closing bracket names nothing, so the pair recalls
  nothing for the solver, and the two editors then behave as one.
- **The editor opens on the user's latest code for the problem, where that code
  is work in progress.** The latest code is the newer of the unsent draft the
  browser holds and the code of the last attempt the engine stored. Reopening a
  half-solved problem continues it, where a blank file would cost the work.
- **Code from a solve is never carried into a new sitting.** The editor opens
  on the signature when the user's last attempt on the problem solved it and
  that sitting is over. Prefilling an answer turns a re-solve into reading it,
  and nothing is then retrieved. While the solving sitting is open, the
  editor keeps what was typed in it, so a better form can follow a brute
  force.
- **Code from before a card run is never carried into that run's problems.** A
  problem opened from a card with a run open carries only code written after
  the run began. The run measures solving from its start, as
  `../api/card-runs.md` gives.
- **A press restores the user's last solve into the editor.** The press is
  offered where the user has solved the problem before and the editor did not
  carry that code. The editor's undo takes the restore back.
- **An attempt made after a restore says so.** The attempt carries `restored`,
  and mastery does not count it as a solve. A solve typed over a restored solve
  is not an independent solve, as a hinted recall pass is not a pass.

## 4. The submission

- **A solved sitting takes further submissions.** A user who solved by brute
  force submits the better form in the same sitting. Ending the sitting at the
  solve split one session on one problem into two sittings. The second was
  solved on its first submission, so it counted as a second review and a
  second execution score of 1 at the same moment.
- **A sitting's verdict is read through its first solve.** The rating and the
  execution score read the attempts up to the first solve and no further. A
  later attempt that fails, on a form the user is trying, then leaves the
  verdict as it was.
- **A failing submission shows the first case it failed, whole**: the
  arguments, the expected value, and the value the submission returned or the
  exception it raised. An outcome on an input the solver cannot see is debugged
  by guessing, and guessing at an input is not the skill a sitting measures.
- **A cold sitting shows the number of the first failing case, and not its
  input**, as `../api/rating.md` gives.
- **The first case is first in the order the problem carries its cases.** The
  cases written with the statement come before the mutation loop's and the
  separating case, so a small example is shown where one fails.
- **The case is shown whatever its size.** A trimmed input is an input the
  submission never failed on.
- **A shown case can be special-cased, and nothing guards against it.** A
  solver can patch one input per submission until every case passes.
  `../README.md` gives why the loop does not guard a verdict. Each submission
  mints an attempt, so the patching stays readable in the log.

## 5. The claim and the label

- **Each submission is reviewed on its own.** The web reviews the
  submission whose tab is open. The phone reviews the submission under the
  verdict, or the one opened from its Submissions tab. A submission that
  failed on syntax and the one that passed are separate evidence, so a
  learner claims and labels each.
- **The label and the claim are cheap only here.** The candidates are the
  problem's own two or three techniques, the drilled one is the default since
  selection picked the problem by it, and the attempt is minutes old. Two facts
  a classifier has to infer later cost a keystroke each at this moment.
- **The claim is asked before the label.** The claim asks which techniques the
  code used, and naming them puts the approach the solver took into words. The
  label then asks whether the solver held that approach, which is the question
  the claim has just framed.
- **One press stores the claim and the label.** The two answer one attempt, so
  a press each would have the solver confirm the same attempt twice.
  [Claim dialog][claim-dialog]
- **A skipped label stops nothing.** The loop moves to the next attempt of the
  sitting, and the attempt stays unlabelled. `../api/self-labels.md` gives
  what a skip leaves.
- **The loop does not retire a problem.** A statement that asks for something
  its cases do not decide is retired by hand, in the terminal, and
  `../api/problems.md` gives who retires one. A sitting can send a retirement
  request from under the statement, and the request retires nothing until the
  author acts on it, as `../api/retirement-requests.md` gives. A self-label
  written before the retirement stays, and the board's read-time exclusion
  keeps that attempt out of mastery.

[claim-dialog]:
  ../web-app/pages/problems/problem/README.md#the-claim-and-the-label

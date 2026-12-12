# Drill loop

A learner chooses a problem, tries code against selected cases and submits
it for grading. The [sitting journey](../journeys/sitting.md) follows the
learner through the [problem page](../web-app/pages/problems/problem/README.md).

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
    participant pick as Pick
    participant template_schedule as Template schedule
    participant card_states as Card states
    participant mastery as Mastery
    participant attempt_claims as Attempt claims
    participant self_labels as Self-labels
    participant predictions as Predictions
    learner->>web_app: practises in a browser [a web browser]
    web_app->>submission: submits code for the problem#59; runs it on the cases the user chose
    submission->>run_faults: reserves a run under the caps
    submission->>sitting: reads the running timer
    sitting->>database: revises the timer and a stored sitting in place
    submission->>runner: runs the code against the problem's cases
    runner->>problems: reads the problem's cases
    problems->>database: reads the corpus
    runner->>broker: asks for one run: code, arguments, cap
    broker->>sandbox: starts one container per run, the run on standard input [docker run -i]
    submission->>attempt_log: appends the attempt and its verification
    attempt_log->>database: appends to the user's log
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

## 1. The board

[Overview](../web-app/pages/practice/board/README.md) offers a starting
card on the first visit. Returning learners can follow the
[pick](../api/pick.md) or resume a card.

## 2. The candidates

The learner can also filter Problems or open a
[technique](../web-app/pages/practice/technique/README.md) to see its cards
and problems. The list withholds the statement. Reading a card is optional.

## 3. Opening the problem

Opening the statement starts no sitting or timer. Learners can browse
several problems before deciding which one to solve.

### The clock

Practice is untimed until the learner presses Start timer. The learner
controls pauses, so hiding the page leaves the clock running. The editor
stays usable during a pause. Submitting then records the elapsed time up
to the pause. [Timer rules](../api/sitting.md#the-timer) cover stopping
on a solve and changes made while judging.

### The editor

- **The editor proposes no name from the standard library.** The editor a
  sitting is typed into highlights syntax and indents. A solver offered
  `bisect_left` after three characters has recalled no form, and the sitting
  exists to measure recalling the form. The recall trainer in
  `recalling-a-template.md` holds the same rule.
- **The editor pairs a bracket or a quote as it is typed.** A closing bracket
  names nothing, so the pair recalls nothing for the solver.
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

- **An untimed sitting stays open after a solve.** The learner can improve
  a brute-force solution without earning a second review in the same
  sitting. A timed solve stops the timer and ends that sitting.
- **Scoring stops at the first unaided solve.** Later failures in the
  same sitting leave the execution score and review unchanged.
- **A failing submission shows the first case it failed, whole**: the
  arguments, the expected value, and the value the submission returned or the
  exception it raised. An outcome on an input the solver cannot see is debugged
  by guessing, and guessing at an input is not the skill a sitting measures.
- **The first case is first in the order the problem carries its cases.** The
  cases written with the statement come before the mutation loop's and the
  separating case, so a small example is shown where one fails.
- **The case is shown whatever its size.** A trimmed input is an input the
  submission never failed on.
- **A shown case can be special-cased, and nothing guards against it.** A
  solver can patch one input per submission until every case passes.
  `../README.md` gives why the loop does not guard a verdict. Each submission
  mints an attempt, so the patching stays readable in the log.

## 5. After submission

The Submissions tab keeps code and verdicts. Regular practice asks for
neither a [technique claim](../api/attempt-claims.md) nor a
[self-label](../api/self-labels.md). Learners can return to the editor or
the card.

A [retirement request](../api/retirement-requests.md) leaves the problem
available until the author acts. [Retirement](../api/problems.md) keeps the
attempts in history. Only a defective problem loses its mastery credit.

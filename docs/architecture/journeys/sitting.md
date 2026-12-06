# A sitting

A user picks a problem, solves it in the editor against its own cases, and
says which techniques the code used and why the attempt went the way it did.
This page follows the `sitting` journey in `../model.toml`. It starts at the
board's pick, a technique's problems, or the problem listing. It ends at a
solved problem, or one the user left, with its claim and its label answered.

`../flows/drill-loop.md` gives the rules of each step, and this page cites it
rather than restating them. Each component below is named by its id in
`../model.toml`, and its file under `../api/` or `../core-package/` gives its
rules.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Practise and solve](workflows.md#practise-and-solve) | Browse and pick an algorithm problem<br>Open a statement and recover editor work<br>Run a practice clock<br>Grade an algorithm submission<br>Record a technique claim and failure label<br>Diagnose a failure and select the next rep<br>Report a problem and decide whether to keep it<br>Execute untrusted learner code |
| [Account and support](workflows.md#account-and-support) | Send feedback and surface client or runner faults |

## 1. Choosing a problem

- **The web and phone offer problems from the board, a technique page, and
  the Problems list.** The web routes are `/algorithms`,
  `/algorithms/techniques/:technique`, and `/algorithms/problems`. On the
  phone, the Algorithms tab opens the board.
  `../web-app/pages/practice/board/README.md` gives the board.
- **The board serves one pick above its lists.** The pick is the schedule's
  offer, read by `pick` from the three folds. `failure-diagnosed.md` follows
  how a failed sitting moves the next pick.
- **`practice-screens` in the shared core computes what each of the three
  pages says**, so both clients name the same rows in the same order.
- **Choosing stores nothing.** A candidate is listed without its statement, as
  the drill loop's step 2 gives.

## 2. Reading the statement

- **Opening a problem serves its statement and mints nothing.** The web opens
  `/algorithms/problems/:problemId`, and the phone opens the Problem screen.
  `problems` reads the statement from the corpus. The line above the statement
  names the difficulty, techniques, and the user's counts on the problem and
  its cards.
- **A user may open any number of statements and leave.** No record says a
  problem was opened, as `../api/sitting.md` gives.
- **A query parameter on the web names where the user came from**, and the way
  back returns there. `../web-app/pages/problems/problem/README.md` gives
  `?technique=`, `?card=` and `?from=problems`.

## 3. The timer and the editor

- **A timer starts when the user presses Start timer.** `sitting` stores the
  timer, and `core-sitting` in the shared core sends the requests that start,
  pause, resume and stop it, on both clients. Practice is untimed until then.
- **The user pauses the timer.** A hidden page or a backgrounded app leaves
  it as it is. The server stores each pause as an interval and excludes it
  from the elapsed time.
- **The editor proposes no standard-library name.** The phone's own keyboard
  offers the names the file already declares. `../flows/drill-loop.md` gives
  both rules under The editor.
- **The editor opens on the user's work in progress, and never on a solve.**
  A press offers to restore the last solve, and an attempt made after it
  carries `restored`, which mastery does not count as a solve.
- **A gap of 45 minutes, or a timer start, begins the next sitting.**
  `../api/sitting.md` gives how sittings are derived from the log.

## 4. Submitting

- **A submission goes to `submission`, which refuses it past the run caps.**
  The caps are 10 a minute and 60 an hour, and `run-faults` is counted beside
  the attempts. `../api/submission.md` gives the caps.
- **A submission while no timer runs is untimed.** Untimed practice is a
  legitimate way to practise.
- **`runner` runs the code against the problem's cases**, through the broker
  and one sandbox container per run. `../api/runner.md` gives how each case is
  decided.
- **`attempt-log` appends the attempt and its attempt verification.** The
  attempt carries the timer's id and the elapsed time where a timer runs.
- **A failing submission shows the first case it failed, whole**: the
  arguments, the expected value and the value returned or the exception
  raised.
- **A sandbox that answers no result stores a run fault and no attempt.** The
  user is answered 503, and the fault still counts against the caps. Each
  client shows the refusal under the editor: the sandbox failed on this run,
  and the run still counts. The editor keeps the code.
- **A solve does not end the sitting.** The user may submit a better form in
  the same sitting, and the verdict is read through the first solve.

## 5. The claim and the label

- **Each submission is reviewed on its own, when the user asks.** The web
  asks from the submission's tab in a dialog, and the phone from Review
  attempts in a sheet.
- **The claim comes first: which techniques the code used.** The candidates
  are the problem's own techniques, the drilled one the default.
  `attempt-claims` stores the claim, and a decline is a claim too.
- **The label comes second: why the attempt went as it did**, as one failure
  mode. A solved attempt takes `speed` or `none`, and an unsolved one takes
  `gap`, `rust` or `syntax`. `self-labels` stores the label.
- **One press stores both.** A skipped label stores nothing, and a skipped
  claim leaves the fallback standing: the problem's own techniques.
- **A problem opened from a card offers the card's next rung** beside the way
  back, once it is solved.

## 6. Asking for a retirement

- **A quiet press under the statement asks the author to retire the problem.**
  The web opens a dialog and the phone a sheet. The request names
  `defective` or `copied` and a required note.
- **`retirement-requests` stores the request, and the problem stays served.**
  The author reads it on the inbox and retires the problem by hand, in the
  `author-review` journey.
- **The user learns of a retirement only from the problem's page**, which
  says the problem is retired and serves nothing. A reply on a kept problem
  is deferred, as `../api/retirement-requests.md` gives.

## Where the web and the phone differ

`../core-package/screens.md` marks a sitting `by platform`, and gives the
reasons.

- **The phone holds the statement, the editor and the submissions as three
  tabs** under one bar holding the timer. The web holds the statement and the
  editor side by side on one page, and the submissions in a tab beside the
  statement.
- **The phone's own keyboard types the code**, as `../native-app/README.md`
  gives.
- **Signing out on the phone deletes the unsent code** with the rest of the
  phone's copy. The web keeps the draft in the browser.

## What each step stores, and what reads it

| Step | Stores | Read later by |
|---|---|---|
| Start timer, and each pause, resume and stop | the timer, revised in place | `card-states`, for skipped rungs |
| Each submission | an attempt and its attempt verification | `mastery`, for execution; `template-schedule`, as a review where the problem was written for a template; `card-states`, for solved rungs; the diagnoser, for a failed attempt |
| A submission the sandbox did not answer | a run fault | `submission`, against the caps; the author's inbox |
| The claim | an attempt claim | `mastery`, crediting the techniques; the board's counts |
| The label | a self-label | `mastery`, for the failure mode; the diagnoser, scored against it |
| The retirement press | a retirement request | the author's inbox, through `author-reads` |

`failure-diagnosed.md` follows the stored attempt and label into the next
pick, and `cold-sitting.md` follows a cold sitting into the rating.

# A picked problem

The page at `/algorithms/problems/:problem_id` and the phone's Problem
screen show the problem and its sitting. They also handle the claim,
failure label and retirement request.
[Shared workspace](../../shell/README.md#coding-workspaces)

## The page and its path

- **The problem's page holds the statement and the sitting.** The path serves
  the statement and stays, since serving mints nothing, as
  `../../../../api/sitting.md` gives. A retired problem's path reads as its
  record and serves nothing.
- **The web workspace opens on the title, difficulty and statement.** Attempt
  counts follow the statement. A disclosure holds the techniques and related
  cards so the learner can try the problem before revealing a hint. Wide
  screens give the editor three fifths of the workspace. Narrow screens open
  on Problem and keep the editor mounted when switching to and from Code.
- **A query parameter names where the user came from.** The picked problem is
  `/algorithms/problems/:problem_id` whichever page offered it, since a
  card's ladder
  opens the same problem as a rung. `?technique=` names the technique the pick
  came from, `?card=` names the card, and `?from=problems` names the
  listing, which holds no record of its own to name. A listing filtered to one
  tag adds that tag as `?technique=`, since picking one tag is drilling for
  that technique as a pick from the board is. The problem's page keeps the
  technique and the card: the way back returns where the pick came from, and
  the claim answers for the card's own technique where a card offered the
  problem.
- **A sitting has no path of its own, and `?sitting=` names it on the
  problem's path.** Before the first clock press, test run or submission
  no sitting exists, so the page's address cannot name one from its first
  load. The page adds the parameter once the sitting is minted, replacing the
  address rather than adding a history entry.
- **A reload reads the sitting `?sitting=` names, running or ended.** Its
  verdict and the option to review attempts remain available. Without the
  parameter, a reload finds the sitting the problem has running, where one runs.
- **The phone's Problem screen reopens the sitting the problem has running.**
  The phone has no address to carry `?sitting=`, so opening the screen, or
  the app again after it was closed, reads the running sitting with the
  statement. Its own unsent code and its clock come back with it. Review of an
  ended sitting is available while its screen remains open.

## The sitting

- **Pausing freezes the elapsed clock.** The statement stays visible and
  the editor and Submit stay usable. Resume restarts timing.
- **A regular sitting has no End press, and the idle bound ends it.** The
  idle bound gives the same end as a press, at the last activity. A press
  mattered only to restart the same problem within 45 minutes, and it took
  room in the toolbar.
- **The clock shows `0:00` until Start.** If the first submission or test
  run begins the sitting before the clock starts, no clock is shown. Start
  timer alone says the clock has not run, and a label such as `untimed` read
  as a missing value. The
  editor starts with the signature on a first visit. The shortcut hint
  hides at narrow widths, and Restore my last solve stays beside Submit
  when a prior solve is available.
## Run and its results

- **Run sits beside Submit, and runs the code on the cases in the Testcase
  tab.** A test run mints no attempt, so a learner checks a draft without the
  check counting against the verdict. `../../../../api/submission.md` gives
  which cases it takes and where an own case's expected value comes from.
- **Testcase and Results share the panel under the editor, the line between
  the panel and the editor dragged to share the pane's height.** The strip
  names the last result in one line. Run opens Results, and the Testcase
  tab is open before the first run.
- **The Testcase tab starts on the samples, a case per tab.** Each argument
  is a JSON field under its parameter's name, read from the signature. A
  signature the page cannot read gives one field holding the argument list.
  The learner edits a case, removes it, adds one copying the case shown, up
  to eight, and resets to the samples. The browser keeps the edited cases
  per problem, as it keeps the draft code. A field that is not JSON is
  marked when Run is pressed, and nothing is sent.
- **A test run shows each case whole, one at a time:** the arguments, the
  expected value, the value returned and the error. A case the reference
  gave no value for reads not checked, with a note saying the arguments may
  not fit the statement. A submission shows the case strip and the first
  failing case whole, and replaces the test run's results.
  [Submission verdicts](../../../../flows/drill-loop.md)
- **Before the first run, the results say what each press does.** Run tries
  the cases in Testcase and records no attempt. Submit runs every case and
  records the attempt.

## Leaving and settling

- **The sitting names its way back as a press, running or ended.** Leaving a
  sitting's page costs nothing: the clock is the user's to run, and the
  unsent code is kept. The press returns to the page the problem came from:
  the card, the technique, the listing or the board, and names that page. A
  solved or ended sitting stays on the page, and its press is
  the page's next act.
- **A solved or ended sitting opened from a card offers the card's next rung
  as its next action.** On the web it appears below the verdict and the
  toolbar keeps its return link. The page reads the card again after a solve
  so the latest result counts. The rung offered excludes the current problem.
  Without the press, a user working down a ladder returned to the card between
  every two rungs. The phone shows the press under the bar, since a rung's title
  does not fit beside the clock.
- **An ended sitting's code is read-only.** The code reads back as it was
  submitted, and the next sitting on the problem opens on the signature, as
  `../../../../flows/drill-loop.md` gives. A submission typed over the solve
  would be a solve read rather than recalled. A solved sitting still running
  stays editable. A later solve in it moves nothing, since the verdict is read
  through the first solve.
- **A reopened sitting reads back its last submission: the code and the
  verdict.** Reading the sitting returns them from the stored attempt and its
  verification. Kept in page state alone, both were lost to a reload, and an
  untimed sitting's draft names no sitting, so the editor opened on the
  signature. A draft of the sitting's own still comes first, since it holds
  what was typed after the submission.
- **A run the sandbox did not answer reads as a refusal under the editor**:
  the sandbox failed on this run, and the run still counts. The editor keeps
  the code, and no verdict is shown. Each client reads the sentence from the
  engine's reply.
- **The phone's sitting holds the statement and the editor as two tabs**,
  under one bar holding the clock and its press. The editor stays
  mounted under the statement, so a switch keeps what was typed. The first
  clock press or submission mints the sitting, named by the phone's device
  name, and an ended sitting's press returns to the page the problem came
  from. The phone keeps a problem's unsent code locally, and signing out
  deletes it with the rest of the copy. The app going to the background pauses a
  running clock, and returning resumes only that pause, as a hidden page
  does on the web.
  A press under the editor restores the last solve, which the attempts then
  report.

## The claim and the label

- **Review attempts appears below the verdict after any submission of a
  regular sitting.** The learner opens the review to correct technique
  credit, and to label a failed attempt. The sitting has no End press, so a
  failed attempt is reviewed while the sitting runs.
  The web dialog and phone sheet show the submitted code for each attempt
  without a user claim.
- The dialog preselects the technique used to pick the problem when one
  is known. One Save records the claim with its confidence and any label
  chosen. The attempt's verdict determines which labels are available.
  When every case crashes the dialog asks for the claim alone. The review
  can be dismissed at any point. The engine uses the standing claim or
  falls back to the problem's techniques for attempts the learner skips.
  [Failure labels](../../../../api/self-labels.md)

## Retirement

- **A request to retire the problem is a quiet press under the statement**,
  on both clients. A reader judges a statement while reading it, so the press
  sits under the text being judged. Once sent, the press is replaced by a line
  saying the author reads the request, until the page is left. The problem
  stays served, and a later visit offers the press again, since a user may
  send several requests on one problem.
- **A retired page says so and serves nothing.** The serving call refuses a
  retired problem, so no statement is shown and no clock starts. The page
  reads as the record of what the user did on that problem.

## An assisted sitting

- **The problem page starts regular practice.** An existing assisted sitting
  reopened from its saved link still shows the assistant beside the editor.
- **The panel reads the sitting's exchanges on reload.** Sending a message
  includes the current editor contents. Each answer stays visible while the
  learner edits, runs custom arguments or submits to the problem's cases.
- **Insert into editor puts the suggestion on the current line or replaces
  the selection.** The finished sitting shows each suggestion's fate beside
  its code block. The case verdict stays below the editor.

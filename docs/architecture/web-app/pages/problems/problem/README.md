# A picked problem

The page at `/algorithms/problems/:problem_id` and the phone's Problem
screen show the statement, editor, submission history and retirement request.
[Shared workspace](../../shell/README.md#coding-workspaces).
[The screen's layout](screen.md)

## The page and its path

- **The problem's page holds the statement and the practice on it.** The
  path serves the statement and stays, since serving mints nothing, as
  `../../../../api/sitting.md` gives. A retired problem's path reads as its
  record and serves nothing.
- **The web workspace opens on the title, difficulty and statement.** The
  difficulty and the attempt counts share the line under the title, as
  `screen.md` gives. A disclosure holds the techniques and related
  cards so the learner can try the problem before revealing a hint. Wide
  screens give the editor three fifths of the workspace. Narrow screens open
  on Problem and keep the editor mounted when switching to and from Code.
- **The web page draws the workspace's frame before the statement arrives.**
  The toolbar, the pane tabs and the editor's presses show at once, with
  nothing to press. The page asks for the record, the statement, the
  submissions and the code the editor opens on together, so the wait is one
  round trip. Grey bars stand in the Problem pane once the reads have taken
  200ms, and a quicker read draws none. A statement that fails to load says
  so in the Problem pane, with Retry. The frame keeps every pane's place, so
  the page does not move when the statement fills it.
- **A query parameter names where the user came from.** The picked problem is
  `/algorithms/problems/:problem_id` whichever page offered it, since a
  card's ladder
  opens the same problem as a rung. `?technique=` names the technique the pick
  came from, `?card=` names the card, and `?from=problems` names the
  listing, which holds no record of its own to name. A listing filtered to one
  tag adds that tag as `?technique=`, since picking one tag is drilling for
  that technique as a pick from the board is. The problem's page keeps the
  technique and the card so the way back returns where the pick came from.
- **The page's address names the problem alone.** A regular sitting is
  derived from the log and has no id to name, as
  `../../../../api/sitting.md` gives. An older address naming a regular
  sitting as `?sitting=` reads as the problem's own, and the page drops the
  parameter. Only an assisted sitting keeps its `?sitting=` address. A
  reload reads the problem's running timer, and the Submissions tab reads
  past submissions back.
- **The phone's Problem screen reads the running timer the same way.**
  Opening the screen, or the app again after it was closed, brings back the
  timer and the unsent code.

## The timer

- **The page offers Start timer, and shows no clock until it is pressed.**
  Untimed practice is the default, and Start timer alone says no timer runs.
  A label such as `untimed` read as a missing value.
- **A running timer shows its clock in place of Start timer**, in the
  clock-running colour and the code type. The clock is a press whose menu
  holds Pause and Stop, and a paused clock reads `paused` with Resume and
  Stop. The toolbar then holds one item for the timer in every state.
  Pausing freezes the time, and the statement, the editor and Submit stay
  usable. Stop ends the timer, and the page offers Start timer again.
- **A solve stops the timer, and the clock then holds the time to solve**,
  in the muted colour, matching `Solved in <time>`. Its menu offers Start
  timer. `packages/core` decides when the clock holds a solve's time, for
  the web and the phone. A reload reads the timer as stopped and offers Start
  timer, since the timed sitting ended at the solve.
- **The page has no End press and no ended state.** A gap or a timer start
  begins the next sitting without a press, and nothing on the page closes.
- **The editor starts with the signature on a first visit.** Restore my last
  solve stays beside Submit when a prior solve is available.
- **Submit carries its shortcut inside the press**, as `Submit ⌘↵` on a Mac
  and `Submit Ctrl ↵` elsewhere. The shortcut hides at narrow widths. After
  a solve the press reads `Submit again` and is outlined, since the Solved
  tab holds the next step.

## Run and its results

- **Run sits beside Submit, and runs the code on the cases in the Cases
  tab.** A test run mints no attempt, so a learner checks a draft without the
  check counting against the verdict. `../../../../api/submission.md` gives
  which cases it takes and where an own case's expected value comes from.
- **Cases and Results share the area under the editor**, under one tab
  strip, as `screen.md` gives. Run opens Results, and the Cases tab is open
  before the first run.
- **The Cases tab starts on the samples, a row per case.** A row opens to
  its fields. Each argument is a JSON field under its parameter's name,
  read from the signature. A
  signature the page cannot read gives one field holding the argument list.
  The learner edits a case, removes it, adds one copying the case open, up
  to eight, and resets to the samples. The browser keeps the edited cases
  per problem, as it keeps the draft code. A field that is not JSON is
  marked when Run is pressed, and nothing is sent.
- **A test run lists every case, failures first:** the arguments, the
  expected value, the value returned and the error. A case the reference
  gave no value for reads not checked, with a note saying the arguments may
  not fit the statement. A submission's verdict opens in the left pane,
  and the Results tab holds test runs alone.
  [Submission verdicts](../../../../flows/drill-loop.md)
- **Before the first run, the results say what each press does.** Run tries
  the cases in Cases and records no attempt. Submit runs every case and
  records the attempt.

## Submissions

- **The web's left pane holds tabs: Problem, Submissions, and one tab per
  submission opened.** A submission's tab is named by its verdict and
  closes. Submit opens the new submission's tab, so the verdict reads beside
  the code that produced it.
- **Submissions lists the user's attempts on the problem, newest first,
  across every sitting.** Each row shows the verdict, the cases passed, when
  it was submitted and the time to solve where the timer ran. A row of the
  current sitting, a timed one, a cold sitting or an assisted one says so.
  A running cold sitting's attempts are absent until the sitting ends.
  `../../../../api/submission.md` gives the reads.
- **A submission's tab shows the verdict, the case strip, the first failing
  case and the code, read-only**, laid out as `screen.md` gives. The failing
  case shows each argument under
  its parameter's name, as the Cases tab does, then Returned and Expected.
  Add to the cases adds the failing arguments to the Cases tab while it
  holds fewer than eight cases, and shows the added case. A narrow screen
  switches to Code, where the Cases tab is.
- **The list shows no percentile and no chart.** The engine ranks the user
  against nobody, as `../../../../README.md` gives.

## Leaving and settling

- **The page names its way back as a press.** Leaving the page costs
  nothing: the timer is the user's to run, and the unsent code is kept. The
  press returns to the page the problem came from: the card, the technique,
  the listing or the board, and names that page. A solve stays on the page,
  and the Solved tab offers the next act.
- **A solving submission opens the Solved tab under the editor**, the code
  still above it. `packages/core` picks its lines and presses for both
  clients, as `screen.md` gives. `../../../brand.md` gives its look.
- **A solve on a problem opened from a card offers the card's next rung as
  its next action.** On the web it is the Solved tab's main press. The
  toolbar keeps its return link. The page reads the card again after a solve
  so the latest result counts. The rung offered excludes the current
  problem. Without the press, a user working down a
  ladder returned to the card between every two rungs. The phone shows the
  press under the bar, since a rung's title does not fit beside the clock.
- **The editor stays editable after a solve.** A later solve in the same
  sitting moves nothing, since the verdict is read through the first solve.
  A new sitting opens on the signature, as `../../../../flows/drill-loop.md`
  gives, so a re-solve is recalled rather than read.
- **A run the sandbox did not answer reads as a refusal under the editor**:
  the sandbox failed on this run, and the run still counts. The editor keeps
  the code, and no verdict is shown. Each client reads the sentence from the
  engine's reply.
- **The phone's Problem screen holds the statement, the editor and the
  submissions as three tabs**, under one bar holding the timer and its
  presses. The Submissions tab lists the rows the web lists, and a press
  opens one submission with its code and verdict. The editor stays
  mounted under the statement, so a switch keeps what was typed. A timer
  started on the phone is named by the phone's device name. The phone keeps
  a problem's unsent code locally, and signing out deletes it with the rest
  of the copy. The app going to the background leaves the timer as it is, as
  a hidden page does on the web. A press under the editor restores the last
  solve, which the attempts then report.

## The claim and the label

Regular practice shows the submitted code, verdict and case results. Manual
technique review is hidden on both clients. Previously claimed submissions
still show Reviewed. The engine uses the standing claim or falls back to
the problem's techniques. [Failure labels](../../../../api/self-labels.md)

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
  The page offers no timer there, and its submissions and test runs go to the
  stored sitting, so its acts stay grouped by its id.
- **The panel reads the sitting's exchanges on reload.** Sending a message
  includes the current editor contents. Each answer stays visible while the
  learner edits, runs custom arguments or submits to the problem's cases.
- **Insert into editor puts the suggestion on the current line or replaces
  the selection.** The finished sitting shows each suggestion's fate beside
  its code block. The case verdict stays below the editor.

# The problem screen's layout

The strip, the panes and the area under the editor of the page at
`/algorithms/problems/:problemSlug`. `README.md` in this folder gives the
page's behaviour: its path, the timer, the runs and the submissions.

## The context strip

- **A strip under the toolbar names where the problem was opened from.** A
  problem opened from a card reads the card's title, the problem's place on
  the ladder as `Rung 3 of 4`, a progress bar of the required rungs, and
  `2 of 3 required solved`. The page reads the card again after each
  submission, so a solve moves the count at once.
- **The card's title in the strip is a link to the card's page**, underlined
  under the pointer. A learner on a rung reaches the card's reading from the
  card's name, as well as from `Back to the card` in the toolbar.
- **A problem opened outside a card reads `From the overview`**, `From the
  problems` or `From` and the technique. The board and the listing add
  `Practice outside a card. The technique shows after you solve.` The page
  names no technique before the solve, so the strip says when it will.
- **The strip's right end counts the current session's submissions**: it
  reads `2nd try this session` before the second, and
  `Solved on the 2nd try this session` once one solved. The meta under the
  title counts every attempt, so the strip names its narrower count. The
  count reads the rows the submission list marks as the current session's.
  A test run mints no attempt, so the count leaves it out.
- **On a phone the strip wraps to three lines**, so the card's title is never
  cut to fit the counts.

## The Problem tab

- **One line under the title holds the difficulty's `Tag` and the user's
  record on the problem**, as `3 attempts · solved once · last tried 4 days
  ago`. `packages/core` words the record.
- **A thin rule closes the statement.** Under it sit the `Techniques and
  cards` disclosure and the `Report this problem` press, both lined up with
  the statement's left edge. The press's state layer reaches past that edge,
  as a text button's does.

## A submission's tab

- **A submission's tab opens on its result**: `Solved in 19:07` where the
  timer ran, else `Solved` or the first failing case's outcome, in the
  verdict's colour. Under it read the cases passed, as `24 of 24 cases
  passed`, and when it was submitted. The tab's label carries the outcome's
  icon beside its word, so colour is never the only signal.
- **The submitted code is a folded row, `Code · same as the editor`.** The
  learner usually has the same code in the editor beside it, and a second
  copy pushed the case strip and the failing case apart. The row opens by
  itself and reads `differs from the editor` once the editor's text differs.
  It opens too for a submission older than the latest, whose code the
  learner has likely moved past.
- **The tab offers no review press.** A submission claimed before the review
  was hidden still reads `Reviewed`.

## The editor and the area under it

- **The editor and the area under it share the pane's height, split by a
  line with a grip on it.** The grip shows the line can be dragged, which a
  bare 1px line did not. The browser keeps the split, as it keeps the panes'
  widths.
- **Before a run, the area under the editor fits the tab strip, three case
  rows and the presses under them**, 11.5rem at any window height. A
  share of the height cut the third row in half at an 800px window. The
  editor takes the rest, since the code is the work.
- **Each run and each solve grows the area under the editor to 45%** where
  it was smaller, so the result reads without a drag. A split dragged larger
  stays as dragged.

## The tabs under the editor

- **The area under the editor holds one tab strip in every state**: `Cases`
  and `Results` before a solve, and `Solved`, `Cases` and `Results` after
  one. A strip that changed shape with the state moved the tabs under the
  learner's pointer.
- **The strip's right end holds one neutral note.** Before a run it says
  what Run takes, as `4 sample cases · Run checks them`. After a run it
  summarises the run, as `1 of 4 passed · 2 wrong answers · 1 crashed`. The
  rows below carry the verdict colours, so the note stays in the muted text
  colour.
- **While a press runs, the note says what runs**: `Running 3 cases…` for
  Run, and `Submitting… running all 24 cases` for Submit, counting the cases
  the statement is served with. Run and Submit keep their labels, and both
  are disabled until the run ends, as `../../../design-system.md` gives. Run
  opens Results as it starts. A failed submission's note then reads its
  verdict, as `Not solved: 20 of 24 cases passed`.
- **The Cases tab lists one row per case**, its arguments in code type
  under their parameters' names. `Add a case` and `Reset to the samples` sit
  under the rows and stay in view: the rows scroll when the area is short.
  A press pushed out of view under three samples would hide how to add one.
- **The Results tab lists one row per case, failures first.** A row shows
  the outcome as an icon and a word in its verdict colour, the case's name,
  and a folded line: the two values, the error's last line, or a pass's
  time. The first failure opens on its arguments, then the expected and the
  returned value side by side.
- **While Run runs, the Results tab shows the run, never its explanation.**
  The explanation of Run and Submit shows only before any run and while
  nothing runs. A first run shows one pending row per case: the case's name
  and a small spinner beside `running…`, in the result's columns. The run
  returns every case at once, so the results replace the pending rows
  together, each in its row's place.
- **A second Run keeps the last run's results in view, dimmed and inert,
  until the new results replace them.** An empty tab between two runs would
  hide the results the user is comparing against.
- **The expected and the returned value read in one JSON form**, compact and
  unspaced. The server stores a returned value as Python's spaced JSON text,
  and `[1, 2]` beside `[1,2]` would look like a difference.
- **The recall screen's `Case details` are the same list**, one component
  with the Results tab. `packages/core` builds the rows and the summary for
  both, so a run reads alike wherever it ran.

## The Solved tab

- **The Solved tab holds the solved panel**: the heading, then what the
  solve earned, then two presses. A test run moves the selection to
  Results, and the tab stays, so the solve stays one press away.
- **The panel's lines run to 560px**, beside a 128px symbol. Under the 172px
  symbol of the first build a line wrapped near 400px and left its last word
  alone on a line.
- **From a card, the panel names the rung and the card's step**, as `Rung 3
  of 4 done. Every required rung of Sliding window is solved.` and `The card
  moves to Wait. Its first spaced check opens 27 Nov.` The page reads the
  card before the submission and after it, so the line says the step moved.
  The main press is `Next rung: <title>`, and the second `Back to the card`.
- **From the board, the panel names the technique only now**, as `This one
  practises Sliding window: a window kept valid as it slides.` A second line
  says whether the card is started. The main press is `Browse problems`, and
  the second `Open the Sliding window card`. Before the solve, naming the
  technique would give the approach away.
- **With Cases or Results selected after a solve, the strip's right end
  reads the next step**, as `Solved · Next rung: Harbour Crane Shifts →`. The
  next step stays one click away from either tab. Only the press's label is
  the link and carries the underline, since `Solved` is a state, not an act.

## On a phone

- **One row of tabs holds Problem, Submissions and Code on a phone.** An
  opened submission's tab follows Code, so opening one leaves Code in place.
  A second row for the problem pane repeated the word Problem.
- **The context strip takes three lines on a phone**: the origin, the
  attempt, then the rung or the note. The note wraps whole. Cut with an
  ellipsis, it hid when the technique shows, its one fact a reader needs.
- **The strip over the results reads only the passes on a phone**, as
  `1 of 4 passed`. The failures' counts did not fit, and each row under the
  strip names its own outcome.
- **The area under the editor keeps its tab strip on a phone**, as on a
  desktop. A result grows it to 60% of the Code pane, not 45%. At 45% the
  solved panel's second press fell below the pane's edge.

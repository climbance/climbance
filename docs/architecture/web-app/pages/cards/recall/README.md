# A recall

The page at `/algorithms/cards/:slug/recall/:template` and the phone's Recall
screen: one
template reproduced from memory. `/algorithms/cards/:slug/recall` draws the
template and
sends the browser to it.

- **The recall's path names the template by its authored slug**, and the drawn
  path sends the browser to it. A reload then asks for the same form, and a
  user who means to practise one form reaches it by name.
  `../../../../flows/recalling-a-template.md` gives why naming the template
  costs the recall nothing.
- **The phone's Recall screen types the form through the app's keyboard**, into
  the editor `../../../../native-app/README.md` gives. The editor's pad adds
  enter, indent and dedent, a row of the names the file declares, narrowed to
  the word being typed, and a layer of Python's keywords. Its line keys move or
  duplicate a line, and select the block around the caret by indentation, wider
  on each press, so indent and dedent move the block whole. The editor draws an
  indent level two characters wide while the file keeps four, and wraps a long
  line under its own indent. A phone fits some forty characters, where a median
  canonical's widest line is fifty-five. A press beside Run hides the keyboard,
  and the editor then holds some twenty lines, where a median canonical is
  eighteen. A key carries a keyword or a name the file declares, never a
  library name or a line of a form, as
  `../../../../flows/recalling-a-template.md` gives. The screen
  opens from a template's press on Card, and a drawn recall opens beside a run,
  as on the web. A menu switches between the card's templates, where the web's
  page holds the same menu.
- **A recall before its template's spaced check opens says that it moved the
  check.** The phone's result reads `A recall before <date> moves the spaced
  check to <date> or later.` The second date is the recall plus three days. A
  recall is a review, and the check never opens within three days of the
  last review, as `../../../../api/template-schedule.md` gives. The engine
  names the asked template's check as `check_opens` on the prompt, and
  `packages/core` writes the line for both clients.

## The layout

The web page keeps one layout in every state, so nothing moves after Run.

- **The header names the way back and the form's place.** `Back to the card`
  sits at the left. `Recall · Form N of M` sits at the right and opens the
  menu of the card's templates. A drawn recall shows `Recall` alone, since
  the number would name the form asked for.
- **The form's title is the page's heading, in the title role.** A drawn
  recall shows `Recall a form` instead, as the trainer withholds the title.
- **A full-width block in the primary container holds the prompt.** The
  template's trigger sits at the left under `When to reach for it`. The
  hints sit at the right as small outlined presses, one per hint not yet
  taken. The block holds hints alone, so the form is shown only in its own
  pane. A taken hint stays in the block, so the user
  still sees it after Run.
- **Two equal panes sit below the block: `Your recall` and `The form`.**
  Each pane has a header line, a body that scrolls on its own, and a footer
  row the height of a press in every state. A footer that changes its
  content keeps its height, so the editor never shifts.
- **The form's pane holds a dashed placeholder before Run.** The form is
  never in view while the user is recalling it.

## The states

- **Before Run, the left pane holds the editor.** Its footer reads `From
  memory. Running checks it against N cases.` beside `Run the cases`.
- **A graded run names its verdict in the left pane's header.** `Recalled:
  N of N cases` is in the passed verdict colour, and `Not recalled: X of N
  cases` in the wrong one. The editor turns read-only and holds the code as
  it ran.
- **A failed recall withholds the form until a press.** The form's pane
  reads `Not quite yet. Try again as practice, or show the form to compare.`
  with `Try again (practice)` and `Show the form`. A user who tries again
  from memory first learns the form more than one who reads it at once.
- **Try again makes the editor editable, and its run is a practice run.**
  The press reads `Run (practice)`, and the footer says that a run here
  never changes the graded result or the spaced check. The form's pane
  then reads `Practising. The graded result stands. Show the form when you
  want to compare.` with `Show the form` alone.
  `../../../../api/recall.md` gives why no schedule reads a practice run.
- **A passed recall shows the form at once.** The user recalled the form
  already, and the comparison confirms it.
- **The form's footer says what the graded run did to the spaced check.**
  It reads `The check moves to <date> or later.` before the check opens or
  after a run that was not a clean pass. A clean pass at an open check reads
  `This recall passes the spaced check.` `Recall another form` sits beside
  it. `../../../../api/template-schedule.md` gives the three-day floor the
  date adds.
- **After Run, the left footer summarises the run and offers `Case
  details`.** The summary opens on the passes, then counts each failure in a
  fixed order, then names the hint, as `1 of 4 passed · 1 wrong answer · 1
  timed out · 1 crashed · with the notes`. The details list one row per case
  in the same order: the outcome in words beside
  its mark, the arguments, the expected value against the returned one, or
  the error. Colour is never the only signal, since a colour-blind user
  reads the words.

## The comparison

- **The form shown after a graded run is compared with the recall line by
  line.** CodeMirror's merge view sets the two side by side, read-only,
  each in its own pane. Spacers keep each line level with its counterpart,
  and the panes scroll together.
- **Changed lines are marked only when the two versions are alike.** The
  similarity is twice the lines both share over the lines of both, as
  Python's `difflib` counts it, with blank lines and trailing space left
  out. At 0.6 or more, the left footer counts the lines that differ from
  the form. Below 0.6, the two versions sit plainly side by side. The
  footer then says that the recall takes a different approach, to compare
  with the form. A different approach would mark nearly every line, and the
  marks would carry no information.
- **A changed line reads in the primary container on both sides**, with a
  bar in primary at its left edge and its changed characters a step darker.
  A line that differs from the form is no verdict. The verdict colours mark
  the result line in the left pane's header alone.

## At a phone's width

- **Below Tailwind's `lg`, the panes stack, `Your recall` above `The
  form`.** Each pane is as tall as its content, and the page scrolls. An
  editor keeps at least ten lines, so a short recall still leaves room to
  type.
- **The prompt block wraps, with the hints under the trigger.** A row
  beside the trigger would leave the trigger a few words a line.
- **Stacked panes mark their differing lines without the merge view.** The
  merge view levels its two editors by their offsets on the page, so
  stacked panes would gain a spacer a whole pane tall. `packages/core`
  names the differing lines, and each pane marks its own.


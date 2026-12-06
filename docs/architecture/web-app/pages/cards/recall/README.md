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
  check.** The result reads `A recall before <date> moves the spaced check to
  <date> or later.` The second date is the recall plus three days. A recall is
  a review, and the check never opens within three days of the last review, as
  `../../../../api/template-schedule.md` gives. The engine names the asked
  template's check as `check_opens` on the prompt, and `packages/core` writes
  the line for both clients.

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
  taken, offered in order. A taken hint stays in the block, so the user
  still sees it after Run.
- **Two equal panes sit below the block: `Your recall` and `The form`.**
  Each pane has a header line, a body that scrolls on its own, and a footer
  row the height of a press in every state. A footer that changes its
  content keeps its height, so the editor never shifts.
- **The form's pane holds a dashed placeholder before Run.** The form is
  never in view while the user is recalling it.

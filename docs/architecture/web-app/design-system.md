# The design system

The tokens, the shared components and the copy every page of both clients
follows. `areas.md` gives the parts of a page. The Climbance design system on
claude.ai shows the tokens and the components, and changes only when
`/design-sync` runs again, as `.design-sync/NOTES.md` gives.

## Tokens and shapes

- **Consistency across pages outranks fitting one page better.** A shape that
  reads one way on one page and another way on the next teaches the reader two
  rules for one thing. A page that wants an exception gets a different layout
  of the shared shapes instead, and a shape changes everywhere or nowhere.
- **The tokens are the only place a colour, a radius, a spacing step, a type
  size or a font family is defined**: `web/src/index.css` on the web and
  `native/src/ui/tokens.ts` on the phone, named by the same roles. A value set
  inside one component alone is a design no other component follows.
- **Spacing between components and sections reads the role tokens**, `stack`,
  `section` and `gutter`, and inside a component the 0.25rem scale. The roles
  keep the page's rhythm, and spacing inside a component changes nothing else.
- **The app is dense: M3 density -2.** The reader is an engineer who wants the
  facts on one screen. Prose keeps its reading line height, measure and
  spacing, and a press keeps its 48px target on a coarse pointer.
- **The web's colours, type sizes, radii and state layers are Material 3's.**
  Google's `material-color-utilities` generates the colour roles from an ink
  seed, which `web/src/index.css` names with the library's version. Each
  shadcn variable reads an M3 role, so the copied components take M3
  unedited. Every text colour holds WCAG AA contrast on its surface.
- **Each colour token carries both schemes in one declaration**, and the root
  picks one. A token declared twice drifts from its copy.
- **Every radius is derived from one base**, so one edit rounds the whole app.
  At the 0.75rem base the radii are M3's shape scale, 4px to 32px.
- **Every press is one of M3's common buttons.** The page's act is filled, a
  second way in is tonal or outlined, and a quiet control is a text button.
  The act stands out by its fill, since every M3 button has one round shape.
  A text button reads in the content colour, so it is not mistaken for the act.
- **A press is round, and squares toward 8px while held**, as M3 Expressive's
  buttons morph. The pages' presses are 32px, M3's at density -2, and a hero's
  act is 56px. The label is M3's label-large, 14px at weight 500. On a coarse
  pointer, an invisible area grows each press to M3's 48px target.
- **A press shows hover, focus and pressing as an M3 state layer, and
  disabled as M3 draws it.** The layer is its content colour over its
  container at 8%, 10% and 10%. Disabled, its container is at 10% and its
  label at 38% of the surface's content colour. shadcn's fades, to 80% on
  hover and to half when disabled, read as the opposite state.
- **Keyboard focus is M3's indicator**: a 3px outline in the `ring` colour, 2px
  off the element. shadcn's ring at half strength nearly vanished on the M3
  surface. Menu items and options show focus by their highlight instead.

## Colour

- **The primary ink marks the main act, progress and the current selection.**
  Ink keeps the brand colour out of the way, so the verdict colours carry the
  meaning. The act is the page's act and the wordmark's dot, and progress a
  progress bar's filled part. The selection is a selected tab's indicator, a
  switch that is on and a resize handle dragged or focused, as M3 draws them,
  and a picked answer or a map's selected node, in the primary container.
  Links, hover colours and status dots never read in primary.
- **A link reads in the content colour, and inside prose it is underlined.** A
  link that is a control, a text button or a nav item, carries no underline.
  Colour alone never marks a link, so a link in a lesson's text without the
  underline could not be told from the text around it.
- **Code and verdicts carry colours outside the M3 roles**, and each of a
  verdict's four outcomes has a token: passed, wrong, timed out and crashed.
  One `destructive` token cannot separate a wrong answer from a timeout, and
  the drill loop shows that difference on every failure.
- **A state that asks for an act reads neutral.** A certification ready for
  its exam or a refresh, and a lesson ready to read, are states, not progress.
- **A recall's pass and fail read in the verdict's colours**, since they are
  the same outcomes: a clean recall in passed, a failed one in wrong. A hinted
  pass and a form never recalled stay grey.
- **A running clock carries a green dot, a token of its own.** A running clock
  is not a passed case, and the press's label alone left it looking stopped.
- **The phone's colours come from the device's Material palette.** Colours it
  has no role for, such as a verdict's outcomes, live in one file of their own.
- **The neutrals are M3's neutral roles on the hue of slate.** The ground sits
  one surface container below the panels, so a panel reads as a raised sheet
  without a border, in light and in dark.
- **The web opens in the browser's colour-scheme and carries a switch.** The
  switch stores the chosen scheme in the browser alone, since the choice is
  about the machine the reader is at, not about the user.

## Type and code

- **The type scale is named by the role a page reads a size in**, each but
  code at an M3 role's size: title is headline-small, heading title-large,
  body body-large, meta body-medium and micro label-small. A page asking for a
  size by its role cannot choose a size no other page uses. M3's letter
  spacing is left out, since it is tuned for Roboto and the pages set Geist.
- **A page's title reads in the display role, and a section's heading in the
  headline role**, both heavy and set tight, as M3 Expressive's emphasised
  type. The two are the page's landmarks, so they carry its weight. A practice
  screen's pane headings read in the body or meta role instead, since its
  workspace gives its height to the editor and the statement.
- **An eyebrow names what a title or a column is filed under**: the breadcrumb
  over a detail page's title, a hero's label, a sidebar's heading and a
  table's column heads. It reads in the code font, in small capitals.
- **A table's head and a panel's strip read on the primary container tint.**
  The tint marks the line that names the rows under it.
- **Code reads in one mono family, named as a token, and inside a line of
  prose a step below the code role.** A reader who sees three mono families
  reads three kinds of thing. The family's larger x-height makes mono at the
  code role read larger than the prose around it.
- **One mapping colours Python wherever it appears.** The editor and a
  template's form map the language's tags to the same five code tokens. A form
  on a card is rendered from that mapping, since mounting an editor would ship
  the editor to show ten lines.
- **A long line of code wraps, and continues under its own indent**, on both
  clients: a question's code, a detail's example, a template's form, and a
  fence naming a language or `output`. A phone fits some forty characters, and
  scrolling sideways hides a line's end, often the part a question asks about.
- **A wrapped part opens on a dim `↪`, and a copy returns the lines as
  written**, as an editor's soft wrap does. Without the mark a reader cannot
  tell a wrap from a new line, which can answer a question about what code
  prints. A backslash would read as Python's own line joining, and code copied
  with a break at each wrap would not run.
- **`packages/core` cuts the rows, at a column count each client measures**,
  so both clients break a line at the same place. A line breaks where VS Code
  breaks one: at a space, after a comma, a dot or a closing bracket, or before
  an opening bracket. A word is cut only where none of those is near the edge.
- **Authored prose reads on these tokens too.** Each of the markdown
  renderer's own variables is bound to a token. A document's title reads at
  the title role, and its headings at the heading role.
- **A link in authored prose that leaves the app carries a `↗`**, on both
  clients, so a reader pressing a link to the Python docs is not taken out of
  a lesson unwarned. The web opens it in a new tab, the phone in the browser.

## Diagrams and tables

- **A diagram keeps its lines whole and scrolls sideways.** A detail's diagram
  and a fence naming `text` or no language may be drawn in characters, and
  wrapping would break the drawing. A program's output is fenced `output`, so
  its long lines wrap as code does. A detail's diagram that is one markdown
  table alone reads as a table, since a phone shows a third of a drawn
  table's columns at a time.
- **A Mermaid diagram reads as the drawing the seed made, in the page's
  scheme**, scaled to the reading width and never wider than drawn, as
  `../content-repo/modules.md` `## Diagrams` gives. A source with no drawing
  reads as its text, since drawing on the device takes a second or more.
- **A markdown table reads as a grid where its columns fit the reading width,
  and as one block per row where they do not**, on both clients. A block
  opens on the row's first cell, which usually names the row, and gives every
  other cell under its header. A squeezed grid wraps each cell to a few words
  a line, and a grid scrolled sideways hides its last columns.
- **`packages/core` decides a table's shape** from its cells' lengths and a
  column count each client measures, so a table reads the same on the phone
  and in a narrow window.

## Choosing a component

- **A label on a thing is a `Tag`.** A difficulty, a kind and `optional` read
  in one style on every page. A retired or defective thing is a `Tag` in the
  destructive tone, and any other state is a neutral `Tag`, one that asks for
  an act included. `Tag` has no warning tone. A label drawn two ways teaches
  two meanings for one word.
- **A number about a thing is a stat, not a label.** "2 attempts" sits in a
  row's stats, where it lines up with the same number on the next row.
- **Not every control is a press.** A press is a `Button`. A tab, a row that
  opens, a disclosure, which expands a row or a section in place, a sortable
  column head and a map's node are each a shared component, never a raw
  `<button>` or a `Button`. A tab drawn as a press reads as an act.
- **A list to browse and pick from is `PickRow`s, and records to sort and
  compare are a `DataGrid`.** A small grid of figures is a `FigureTable`, and
  a page's headline numbers are `Stats`. `Table` is a part of those, and no
  page uses it directly, so every grid has one of those four shapes.
- **A page opens on a `PageHeader` and is divided by `PageSection`s.** A
  heading built by hand on one page sits a few pixels off the next page's. A
  practice screen, the page of a problem's sitting, a cold sitting or a
  recall, opens on its sitting bar instead: the strip over its panes holding
  the way back, the title and the presses. The login page has none either.
- **A card's explanation is one panel above its forms, and its reference sits
  below them.** A reader meets when to use a technique before its forms.
- **A labelled choice sits in a `Choice`.** One-word options read as a toggle
  group side by side, and options that need a sentence as radios, a line each.
- **A filter shows its options while they fit**: up to six as `Chips`, and more,
  or a list to search, in a `FilterMenu`. A chip shows its state unpressed.
- **A page with up to six sections marks them in a `SectionBar`, and a longer
  page offers a `JumpMenu`.** Six sections fit on the bar at once.
- **An irreversible act asks in an `AlertDialog`, and no other act asks.** A
  confirmation on every act teaches the reader to press through it.

## Writing the interface

- **A press says what happens, verb first, with its object named**: "Start
  the sitting", "Export the record". The reader knows the result before
  pressing. Inside a flow whose object is on screen, a press may be its verb
  alone, such as "Next", "Run" or "Retry", since the object is in view.
- **No press reads "Cancel".** The way out of a confirmation names what the
  reader keeps doing: "Keep solving", "Stay signed in". "Cancel" names no act,
  so the reader rereads the question to learn what it cancels.
- **A confirmation states its consequence in numbers**: "3 records did not
  reach the engine." A count lets the reader weigh the loss.
- **The app's nouns mean one thing each**: problem, sitting, verdict, card,
  technique and claim. `../concepts/terms/` defines each one: problem in
  `corpus.md`, card and technique in `content.md`, and sitting, verdict and
  claim in `log.md`. A noun used for a second thing has two meanings.
- **A tag reads in lower case**: "optional", "medium", "gap". Lower case keeps
  a tag quieter than the title beside it.
- **No text carries an exclamation mark.** A result is stated plainly, and an
  exclamation mark adds praise or alarm the result does not carry.

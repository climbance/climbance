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
- **The web's colours, type sizes, radii and state layers are Material 3's.**
  Google's `material-color-utilities` generates the colour roles from a blue
  seed's hue and chroma, and `web/src/index.css` names the seed and the
  library's version. Each shadcn variable reads an M3 role, so the copied
  components take M3 unedited. Every text colour holds WCAG AA contrast on
  its surface.
- **Each colour token carries both schemes in one declaration**, and the root
  says which of the two is read. A token declared twice would be a value in
  two places, and the two drift.
- **Every radius is derived from one base**, so a single edit rounds or squares
  the whole app. At the 0.75rem base the radii are M3's shape scale, from
  extra-small at 4px to extra-large-increased at 32px.
- **Every press is one of M3's common buttons.** The page's act is filled, a
  second way in is tonal or outlined, and a quiet control is a text button.
  The act stands out by its fill, since every M3 button has one round shape.
  A text button reads in the surface's content colour, since the pages use it
  for navigation, where a blue label would read as a link.
- **A press is round, and squares toward 8px while held**, as M3 Expressive's
  buttons morph on press. The sizes are M3's: 32px, 40px for the pages'
  presses, and 56px for a hero's act. The label is M3's label-large, 14px at
  weight 500.
- **A press shows hover, focus and pressing as an M3 state layer**: its own
  content colour over its container at 8%, 10% and 10%. No variant fills
  its container on hover. shadcn's fade to 80% read as a disabled press.
- **A disabled press is drawn as M3 draws one**: its container at 10% and
  its label at 38% of the surface's content colour. shadcn's fade of the
  whole press to half left a filled press looking enabled.
- **Keyboard focus is M3's indicator**: a 3px outline in the `ring` colour,
  2px off the element. shadcn's ring at half strength nearly vanished on the
  M3 surface. Menu items and options show focus by their highlight instead.
- **A press reaches 48px on a touchscreen, drawn at its own size.** A rule in
  `web/src/index.css` grows an invisible area around each press where the
  pointer is coarse, since M3 asks for a 48px target.

## Colour

- **The primary blue marks the main act and progress**: the page's act, the
  wordmark's dot and the filled part of a progress bar. A knowledge map marks
  its selected node in the primary container. Code and verdicts carry colours
  of their own, outside the M3 roles.
- **A state that asks for an act reads neutral.** A certification ready for
  its exam, one that needs a refresh and a lesson ready to read are states
  rather than progress.
- **Each of a verdict's four outcomes carries a token**: passed, wrong, timed
  out and crashed. One `destructive` token cannot separate a wrong answer from
  a timeout, and the drill loop shows that difference on every failure.
- **A recall's pass and fail read in the verdict's colours**, since they are
  the same outcomes: a clean recall in passed, a failed one in wrong. A hinted
  pass and a form never recalled stay grey.
- **A running clock carries a green dot**, with a token of its own, since a
  running clock is not a passed case. The press's label alone left a running
  clock and a stopped one looking alike.
- **The phone's colours come from the device's Material palette.** The
  colours that palette holds no role for, such as a verdict's four outcomes,
  live in one file of the phone's own.
- **The neutrals are M3's neutral roles on the hue of slate.** The ground sits
  one surface container below the panels, so a panel reads as a raised sheet
  without a border: white on a pale ground in light, a step lighter than a
  charcoal ground in dark.
- **The web opens in the browser's colour-scheme and carries a switch.** The
  switch stores the chosen scheme in the browser alone, since the choice is
  about the machine the reader is at, not about the user.

## Type and code

- **The type scale is named by the role a page reads a size in**: title,
  heading, body, meta, code and micro, a chart's smallest label. A page asking
  for a size by its role cannot choose a size no other page uses.
- **A page's title reads in the display role, and a section's heading in the
  headline role**, both heavy and set tight, as M3 Expressive's emphasised
  type. The two are the page's landmarks, so they carry its weight.
- **An eyebrow names what a title or a column is filed under**: the breadcrumb
  over a detail page's title, a hero's label, a sidebar's heading and a
  table's column heads. It reads in the code font, in small capitals.
- **A table's head and a panel's strip read on the primary container tint.**
  The tint marks the line that names the rows under it.
- **Each other type role but code takes an M3 role's size**: title is
  headline-small, heading title-large, body body-large, meta body-medium and
  micro label-small. M3's letter spacing is left out, since it is tuned for
  Roboto and the pages set Geist.
- **Code inside a line of prose takes a step below the code role**, a token of
  its own. The mono family's larger x-height makes mono at the code role read
  larger than the prose around it.
- **Code reads in one mono family, named as a token.** A reader who sees three
  mono families reads three kinds of thing.
- **One mapping colours Python wherever it appears.** The editor and a
  template's form map the language's tags to the same five code tokens. A form
  on a card is rendered from that mapping, since mounting an editor would ship
  the editor to show ten lines.
- **A long line of code wraps, and continues under its own indent**, on both
  clients: a question's code, a detail's example, a template's form, and a
  fence naming a language or `output`. A phone fits some forty characters, and
  scrolling sideways hides a line's end, often the part a question asks about.
- **A wrapped part opens on a dim `↪`, which no copy carries.** Without the
  mark a reader cannot tell a wrap from a new line, which can be the answer to
  a question about what code prints. A backslash would read as Python's own
  line joining.
- **`packages/core` cuts the rows, at a column count each client measures**,
  so both clients break a line at the same place. A line breaks where VS Code
  breaks one: at a space, after a comma, a dot or a closing bracket, or before
  an opening bracket. A word is cut only where none of those is near the edge.
- **A copy returns the lines as written**, as an editor's soft wrap does. Code
  copied with a break at each wrap would not run.

## Diagrams and tables

- **A diagram keeps its lines whole and scrolls sideways.** A detail's diagram
  and a fence naming `text` or no language may be drawn in characters, and
  wrapping would break the drawing. A program's output is fenced `output`, so
  its long lines wrap as code does.
- **A Mermaid diagram reads as the drawing the seed made, in the page's
  scheme**, scaled to the reading width and never wider than drawn, as
  `../content-repo/modules.md` `## Diagrams` gives. A source with no drawing
  reads as its text, since drawing on the device takes a second or more.
- **A detail's diagram that is one markdown table alone reads as a table**.
  A table drawn in characters scrolls sideways, and a phone shows a third of
  its columns at a time.
- **A markdown table reads as a grid where its columns fit the reading width,
  and as one block per row where they do not**, on both clients. A grid
  squeezed onto a phone wraps each cell to a few words a line, and a grid
  scrolled sideways hides its last columns.
- **A table read as blocks opens each row on its first cell, and gives every
  other cell under its header**, since the first column usually names the row.
- **`packages/core` decides a table's shape** from its cells' lengths and a
  column count each client measures, so a table reads the same on the phone
  and in a narrow window.

## Authored prose

- **Authored prose reads on these tokens too.** Each of the markdown
  renderer's own variables is bound to a token. A document's title reads at
  the title role, and its headings at the heading role.
- **A link in authored prose that leaves the app carries a `↗`**, on both
  clients, so a reader pressing a link to the Python docs is not taken out of
  a lesson unwarned. The web opens it in a new tab, the phone in the browser.

## Choosing a component

- **A label on a thing is a `Tag`.** A difficulty, a kind and `optional` read
  in one style on every page, and a warning or a retired state is a `Tag` in
  its own tone. A label drawn two ways teaches two meanings for one word.
- **A number about a thing is a stat, not a label.** "2 attempts" sits in a
  row's stats, where it lines up with the same number on the next row.
- **A list to browse and pick from is `PickRow`s, and records to sort and
  compare are a `DataGrid`.** A small grid of counts is a `FigureTable`, and
  a page's headline numbers are `Stats`. `Table` is a part of those, and no
  page uses it directly, so every grid has one of those four shapes.
- **A page opens on a `PageHeader` and is divided by `PageSection`s.** A
  heading built by hand on one page sits a few pixels off the next page's.
- **A labelled choice sits in a `Choice`.** One-word options read as a toggle
  group, side by side. Options that need a sentence read as radios, a line
  each.
- **A filter shows its options while they fit**: up to six as `Chips`, and
  more, or a list to search, in a `FilterMenu`. A chip shows its state without
  a press.
- **A page with up to six sections marks them in a `SectionBar`, and a longer
  page offers a `JumpMenu`.** The bar shows every section at once while the
  sections fit on it.
- **An irreversible act asks in an `AlertDialog`, and no other act asks.** A
  confirmation on every act teaches the reader to press through it.

## Writing the interface

- **A press says what happens, verb first, with its object named**: "Start
  the sitting", "Export the record". The reader knows the result before
  pressing.
- **The way out of a confirmation names what the reader keeps doing**: "Keep
  solving", "Stay signed in". "Cancel" names no act, so the reader rereads the
  question to learn what it cancels.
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

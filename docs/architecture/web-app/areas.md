# A page's areas

The parts every page of both clients is built from: the header, the body, the
act, the rows and panels, and the sections of a long page.
`design-system.md` gives the tokens each part reads.

## The header, the body and the act

- **A page carries a header and a body.** The header holds the title and the
  one line that identifies what the title names, such as the technique a card
  teaches. A detail page's header adds a breadcrumb over the title, naming
  its section and the sidebar entry it sits under, each a link.
- **A page's back link is left out where it would name the sidebar's marked
  entry.** The sidebar already offers that way back, one press away.
- **The header reads in every reading of the page**, loading and failed
  included. A page whose header waits for its record leaves a reader on a
  failed load with no title and no way back.
- **Each part of a page is one shared component per client**: the header,
  the four readings, a row, a section's heading and its panel. Every page
  uses it, the knowledge pages and the engine pages alike. A part copied
  into one page drifts from the rest, and the two families of pages read as
  two apps.
- A shared component renders the page's loading, failed and empty states.
  [Read states](pages/shell/README.md#loading-errors-and-empty-results)
- **One page asks for one act.** The board asks what to practise next, a card in
  progress or a technique. The candidates ask for a problem, and the sitting
  asks for a submission. The clock's press sits in the bar as a control, not as
  an act the page waits on. A page offering two acts of equal weight makes the
  user choose before the flow asks them to.
- **The act reads as the page's one primary press.** The phone holds it in
  the bar at the bottom of the screen, where the thumb rests, and the web
  holds it in the page. A second way in reads at a lower weight, as the
  module's Quiz yourself does beside Study module.


## The two layouts

- **Every web page except a sitting uses the same frame.** Section
  navigation sits at the left edge and page context sits at the right edge.
  The main column is centred in the window and spans at most 60rem
  including its gutters. Equal outer columns keep it centred when empty.
- **Each page supplies its own context.** A card shows its study actions
  and progress. The problems listing has no right column. The right
  column stays in view while the main column scrolls.
- **Prose stops at 52rem inside the content column**, about 100 characters
  a line. A line of prose wider than that is hard to track back to the
  next line's start.
- **Under 72rem the right column's content reads in the page, under its
  header**, so the title still opens the page. A card's panel reads under
  its explanation instead, as `pages/cards/card/README.md` gives. Under
  64rem the sidebar folds into a row of underlined tabs under the main bar.
- **A sitting reads in the workspace**: the problem, cold and AI task
  sittings, and the recall. The workspace fills the window under one
  toolbar, and each panel scrolls on its own. A page where the user types
  code needs the height, and a page where the user reads and chooses needs
  the frame. [Coding workspaces](pages/shell/README.md#coding-workspaces)
- **The author area's navigation fills the frame's sidebar**, as
  `pages/author/README.md` gives. Its problems page opens a problem in a
  dialog as wide as the window.
- Public pages use the centre column and open without account navigation.

## Rows and panels

- **A bordered chip is a control, and a destination reads as a link.** The
  listing's filters are chips, since a press toggles one. The techniques the
  board offers are names that underline on hover, since a press opens the
  technique. Two shapes that look alike and act differently teach a reader the
  wrong thing about both.
- **A list of picks reads as rows, and the whole row is the link.** The board's
  techniques, a technique's problems and the cards are each such a list. A
  table spreads one pick over four columns, and the reader then joins the
  columns back together to judge the pick.
- **A list split into sections reads each section under a plain heading with
  its count, above a panel of rows.** The board and the cards list
  split their lists the same way, so a reader learns one shape.
- The board's study rows show progress. The web card catalogue uses the
  description and status to help readers choose a technique.
- A Knowledge module's map draws its subtopics as nodes with prerequisite
  arrows. On desktop the page scrolls through the full map, with wide groups
  stacked to fit the column. Smaller screens keep pan and zoom. A node
  selects a topic or lesson for study.
- The cards' Graph view lays out every card at the content's width, and a
  phone's width as two columns, with no pan or zoom.
  `pages/cards/cards/graph.md` gives it.
- **A row's progress reads as one bar, the same on a card and a module.** A
  card's bar counts the rungs solved, and a module's counts the questions
  passed. A reader then compares two studies by one shape.
- **A row's counts read as one cluster at its right**, each count beside the
  word it counts. A row with nothing counted says so in one word, since three
  counts of nothing say less than `never` does.
- **Below 640px the counts read on a line under the title, on both clients.**
  At the right, the counts keep their width and leave the title a column a
  word or two wide.
- **A panel holds what a page carries beside its reading**: a block on the
  card surface, with no border. The counts a card run reached and a
  submission's verdict are each one. Every panel carries the same radius and
  ground, so a reader tells a panel from the reading by its shape alone.
- **A page's next act can sit in a hero**: a panel on the brand's wash,
  holding an eyebrow, the headline and the act. `brand.md` gives its look.
  The board's next pick is one. A page holds one hero at most, since a hero
  marks the page's act.
- **A panel's header strip names a record, and opens it.** A strip that named
  a record and opened nothing would be a dead end.

## The section bar

- **A page longer than a screen carries a bar naming its sections.** The bar
  stays at the top of the window while the page scrolls, and it marks the
  section the reader is in. A press on it jumps to that section.
- **The bar scrolls sideways to keep the marked section in view**, as the
  navigation does at phone width. A phone holds two or three of a lesson's
  sections, and a mark the reader cannot see says nothing.
- **An edge of the bar fades where more sections lie past it.** A row cut at
  the screen's edge reads as a row that ends there.
- **At the end of the page the bar marks the last section.** The last section
  is often shorter than the screen, so its heading never reaches the top, and
  the mark would otherwise stay on the section before it.
- **A section pressed on the bar stays marked until the reader scrolls by
  hand.** A jump near the end lands at the end of the page, where the rule
  above would mark the last section rather than the one pressed.

## Sections

- **Collapsible sections start open and close from their headings.** The
  count beside a closed heading stays visible. On the web, a card's
  sections stay open for continuous reading.
- **Which sections a reader closed is not stored**, in the browser or
  anywhere else, so a reload opens every section again.
- **A section of rows sits in a panel under its heading**, the rows edge to
  edge and divided by lines. The panel's ground groups the rows into one
  list.
- **A section of prose reads bare under its heading.** A code block inside it
  is then the only box on the page. A panel around the prose put a box inside
  a box and cost four characters of a phone's code width.
  The web's card is the exception: its explanation and its reference read
  in panels, as `pages/cards/card/README.md` gives, and hold no code block.
- **A lesson and the phone's card brief are cut at their `##` headings**,
  each heading a section of the page. The web's card reads its brief by its
  five sections instead. Without a panel, a heading inside a section would
  read as a section of its own, so no section holds one. Text before the first
  heading reads under the brief's own title.

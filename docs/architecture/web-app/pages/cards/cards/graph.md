# The cards graph

The Graph view of the web page at `/algorithms/cards`, opened by
`?view=graph`. The graph draws every card and every requirement between two
cards. `README.md` gives the List view.

## The page

- **The graph uses the full width of the content, the right column's space
  included.** The List view's right column holds Your card progress. The
  Graph view has no right column, no toolbar and no progress panel. The List
  and Graph view switch stays at the title's right.
- **A caption under the title reads: "An arrow points from a card to the
  cards that build on it. Filled cards are the ones you have started."** The
  graph sits on the page's background, with no box around it.

## The layout

- **`planCardGraph` and `cardGraphLayout` in `packages/core` compute the
  layout, as pure functions of the cards and the content width.**
  `planCardGraph` searches the order of the cards, and runs once per list of
  cards. `cardGraphLayout` places the cards at a width, and runs again when
  the width changes.
- **Every card is 136 by 64 pixels.** A name wraps onto two or three lines.
  A word with a hyphen, such as `0-1` or `Bellman-Ford`, never breaks.
- **A card's column is the longest chain of cards it builds on.** A card
  building on no card sits in the first column.
- **Linked cards form a group.** The largest group sits on the left. The
  smaller groups stack in a block to its right, or under it when the window
  is too narrow for both blocks.
- **The cards with no links follow under the heading "Cards with no links",
  in a grid**, ordered by name.
- **Within a column, a card sits near the mean height of the cards it is
  linked to**, keeping its column's order and spacing.

## The arrows

- **An arrow runs in horizontal and vertical segments only, through the gaps
  between columns.** An arrow never passes behind or across a card, which
  would read as a link to that card.
- **A card with several cards building on it draws one line out to one
  vertical trunk in the gap.** One arrow leaves the trunk for each card
  building on it.
- **A card building on two cards takes the two arrows at two points of its
  left edge.** The arrow from the higher card enters higher.
- **A link skipping a column goes round its group, over the top or under the
  bottom.** The link then never passes between the cards of the column it
  skips.
- **The search orders each column so that no two cards' arrows cross or
  touch.** It moves a card or a run of linked cards within its column, and
  tries every order of the first column's runs. It keeps a change that lowers
  the count of arrows over cards, then of crossings, then the total length.
- **When the links make a crossing unavoidable, the layout keeps the fewest
  and names the crossing pairs** in `crossings`. The seeded links have none,
  at 1280px and at a phone's 390px.

## The cards

- **A started card is filled with the card surface, and shows the step mark
  under its name**: the four stage marks and the stage's name, as a card row
  shows them. A lapsed card shows `Check again`, as its row does.
- **A card not started is an outline with no fill.** The started cards then
  read as filled among outlines, as the caption says. The card surface is
  lighter than the page's background in both themes, so the caption holds in
  the dark theme too.
- **A suggested card reads `Suggested` under its name, in the muted meta
  style.** A suggested card is one the API ranks in `suggestion_rank`.
- **The step's name sits at the micro size inside a graph card.** At the meta
  size, `Check again` wraps and overflows the 64px card.
- **A started or suggested card shows two lines of its name, and any other
  card three.** The step mark or `Suggested` takes the third line's room.
- **The colours are the design system's existing tokens**: the card surface,
  the border, the muted text and the outline for arrows.
- **Each card is a link whose accessible name gives its name, its stage when
  started, `suggested` when suggested, and the cards it builds on**, as in
  `Tree DP, builds on DP: the framing procedure and Breadth-first search`.
  A screen reader does not announce the arrows one by one.

## Pointing at a card

- **A card is pointed at while the mouse is over it or it holds keyboard
  focus.** The card, every card it builds on and every card building on it,
  each through any chain of links, stay as they are. `pointedCards` in
  `packages/core` names them.
- **Every other card fades to 30%, and every other arrow to 25%.** An arrow
  stays when both its cards stay. The pointed card's border turns to the
  foreground colour and 2px wide, drawn inside so the name does not move.
- **A strip takes the caption's place, at the same fixed height**, so the
  graph does not move. On the card surface it holds the card's name, its
  summary and its counts.
- **The strip holds no link.** The strip sits above the graph, so the mouse
  crosses other cards on the way to it and points at them instead. The card
  under the mouse is itself the link to the card.
- **The counts read `8 problems · leads to 6 cards`.** The second count is
  the cards building on the card directly, and is left out at zero.
- **A click or Enter opens the pointed card.** Tab moves through the cards in
  reading order: each group column by column, top to bottom, then the cards
  with no links.

## A phone's width

- **The phone's layout takes over when the largest group's columns are wider
  than the content.** It draws two columns, each half the width less the gap,
  and never scrolls sideways.
- **The left column holds the cards other cards build on, and the right
  column the cards building on them.** A link between two left-hand cards
  runs straight down the column, from the first card's foot to the second's
  head. The search ranks an order drawing such a link up the column after the
  crossings and before the length.
- **The lower of two linked left-hand cards sits level with the first card
  building on it**, or as high as the card above allows. Centred on the cards
  building on it, the lower card sat far below the first, under a long arrow.
- **The groups stack down the page, then "Cards with no links" in two
  columns.** No arrow crosses a card or another arrow, and the order may
  differ from the desktop's.
- **The first tap on a card points at it, and does not open it.** A touch has
  no hover. The strip's content then shows in a bar fixed to the foot of the
  screen, on the card surface with a border and a shadow.
- **A second tap on the same card, or "Open the card", opens it.** A tap
  anywhere outside the cards and the bar lets the card go.
- **The page keeps the bar's height free under the graph**, so the bar never
  covers the last cards once the page is scrolled to its end.
- **A tap on a card at any width points at it first**, and the strip shows
  at the caption's place on a wide page. A second tap opens the card.

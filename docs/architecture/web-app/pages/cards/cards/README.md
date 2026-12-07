# The cards

The web page at `/algorithms/cards` and the phone's Algorithms → Cards
screen list every card. Learners can read and start any card.

## Web catalogue

- Continue studying leads the list when a card carries `continue_studying`,
  as `../../practice/board/README.md` gives. It lists Overview's cards in
  Overview's order, a kept card with a review due included. Every card row on
  this page is the one card row component that page describes. The card
  lists on a lesson, a subtopic and a technique use the same rows.
- Suggested for you shows up to four unstarted cards. Cards that build on
  background the learner has met come first, followed by starting points.
  The API assigns each suggestion a `suggestion_rank` from 1 to 4, favouring
  different topics within each group. Other cards have a null rank.
- Kept lists the kept cards with nothing due, by title, above Explore more.
  It is hidden when there are none. A kept card with a review due is listed
  in Continue studying instead, so no card is listed in two groups.
- Explore more groups the cards not started and not suggested by API
  `topic_id`, and sorts by name. The name opens the card, and each card it
  builds on has its own link.
- Every card has a topic, its `topic_id`, and a card with none falls under
  Other techniques. `CARD_TOPICS` in `packages/core` names each topic.
- A card not started shows the card's authored description. Older cards fall
  back to the subtitle or the first sentence of the trigger. A unique title
  prefix can stand alone as the name.
- List opens by default. Graph view draws each prerequisite as an arrow
  from one card to another. Focusing or hovering over a node highlights
  its connections. Each node opens its card. Standalone cards appear in the
  graph without arrows. On desktop the full graph scrolls with the page.

## Search and topic

- **A toolbar under the title row holds a search, "Search cards", and a Topic
  menu.** The toolbar shows in List view alone. The search is up to 320px
  wide, and narrows to share its row with the menu down to 8rem. The menu
  wraps under it only when a long label, such as `Topic: Dynamic
  programming`, leaves the search less room than that.
- **The search finds a card by its name or its summary, case-blind, as the
  reader types.** Each letter replaces the URL rather than adding a step, so
  the browser's back button skips the letters typed.
- **The Topic menu offers `any`, then each topic, and one pick at a time.**
  Its label reads `Topic`, or `Topic: <name>` once a topic is picked. Each
  option counts the cards the search leaves in it, as the problem listing's
  filters count, so no option offers a topic the search has emptied.
- **The URL carries the search and the topic**, as `?q=` and `?topic=`.
- **A search or a topic keeps every section in its order, each holding only
  the matching cards.** A section or a topic group with no match is left
  out, and each heading's count counts the matching cards.
- **A line above the sections counts the matching cards, as `2 cards`.** A
  ghost button "Clear the filter" beside it clears the search and the topic.
  With no match, the line reads `0 cards`, followed by "No card matches.
  Change the search or the topic." and no section.
- **The right column holds Your card progress, Overview's panel**, counting
  every card whatever the filter. In a narrow window it follows the main
  content. `../../practice/board/README.md` gives the panel.

## Native list

- **The phone lists Continue studying, then Kept, as the web does, and
  groups the cards not started by depth.** A kept card with a review due
  comes before Kept. Each row is the web's card row, built from the same view
  in `packages/core`.
- **A card not started names the cards it builds on in its text.** The
  phone's row has no room for a link per card.
- **The phone has the web's search and Topic menu, sharing one row as on
  the web, and its count line and no-match line**, from the same filter in
  `packages/core`. The filter lives in the
  tab while it is open, since the phone has no URL to keep it in.
- **Your card progress is the screen's last section**, the panel the phone's
  Overview shows, counting every card whatever the filter.

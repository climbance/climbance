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
- A card not started shows the card's authored description. Older cards fall
  back to the subtitle or the first sentence of the trigger. A unique title
  prefix can stand alone as the name.
- List opens by default. Graph view draws each prerequisite as an arrow
  from one card to another. Focusing or hovering over a node highlights
  its connections. Each node opens its card. Standalone cards appear in the
  graph without arrows. On desktop the full graph scrolls with the page.

## Native list

The phone lists Continue studying, then Kept, as the web does, and groups
the cards not started by depth. A kept card with a review due comes before
Kept. Each row is the web's card row, built from
the same view in `packages/core`. A card not started names the cards it
builds on in its text, since the phone's row has no room for a link per
card.

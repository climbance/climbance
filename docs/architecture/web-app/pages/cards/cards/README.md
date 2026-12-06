# The cards

The web page at `/algorithms/cards` and the phone's Algorithms → Cards
screen list every card. Learners can read and start any card.

## Web catalogue

- Continue studying leads the list when the learner has cards in progress,
  as `../../practice/board/README.md` gives. Each row links to its card and
  shows its card step, ladder progress and the technique's ability. The most
  recently active card comes first. Overview uses these rows with additional
  study details.
- Suggested for you shows up to four unstarted cards. Cards that build on
  background the learner has met come first, followed by starting points.
  The API assigns each suggestion a `suggestion_rank` from 1 to 4, favouring
  different topics within each group. Other cards have a null rank.
- Explore more groups the remaining cards by API `topic_id` and sorts by
  name. The title and description open the card. Each topic below them has
  its own Builds on link. A started card's row carries the strip of its card
  step, as `../card/README.md` gives, in place of a label per card state.
- Each row shows the card's authored description. Older cards fall back to
  the subtitle or the first sentence of the trigger. A unique title prefix
  can stand alone as the name.
- List opens by default. Graph view draws each prerequisite as an arrow
  from one card to another. Focusing or hovering over a node highlights
  its connections. Each node opens its card. Standalone cards appear in the
  graph without arrows. On desktop the full graph scrolls with the page.

## Native list

The phone groups cards by depth and names the cards a locked card waits on.
Started rows show the card step and its strip, progress, the next spaced
check or recall, and the ability of the card's technique. After the
first attempted recall, marks distinguish a clean recall, a pass with hints,
a failed attempt, a form never recalled and a form without cases.

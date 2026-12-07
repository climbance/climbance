# Algorithms Overview

Algorithms Overview opens at `/algorithms`, and `/` leads to it. The phone's
Algorithms tab is the same screen, and the phone opens on it. Its title is the
subject's name, `Algorithms`, as AI Engineering Overview's is `AI Engineering`.

## The first visit

A first visit is a log in which no card is started. A solved problem does not
end the first visit, since solving a problem starts no card.

- **The header notes that study goes one card at a time.** The note shows on
  the first visit alone.
- **The hero starts on Hashing**, named in `FIRST_CARD` in `packages/core`.
  If Hashing is not listed or waits on another card, the hero starts on the
  first suggested card. A learner new to the subject needs one place to
  begin, and Hashing requires no other card.
- **The hero shows the card's full title, its description and how many
  problems open its ladder easy.** A description has no full stop, as every
  card list shows it. Before the easy-problems sentence the hero ends the
  description with one, so the two sentences read apart. The press opens the
  card's page and starts nothing, since the card's page holds the start.
- **The hero is held until the card's ladder answers.** The easy-problems
  sentence then lands without moving the press. A failed read shows the hero
  without that sentence.

## A returning learner

- **Practise next opens the pick**, as `../../../../api/pick.md` gives. A
  rung's note reads `The next problem in <card>.`, and its press reads
  `Solve the problem`.
- **A kept card's due recall is titled by the card's name**, the name its
  row shows. Its note reads `Review due: recall “<form>” from memory.`, and
  its press reads `Recall the form`. The card's name in the title tells the
  learner which card the review keeps.
- **A kept card's due review served as a problem is titled by the problem.**
  Its note reads `Review due: a new problem for <card>.`, naming the card as
  its row does. The pick serves a problem the learner has not attempted.
- **No offer is listed under the pick.** Each offer a started card holds is
  that card's next step, which its row in Continue studying names.
- **Continue studying lists the cards in progress and the graduated cards
  with a review due.** The engine marks each listed card with
  `continue_studying`, and Overview and Cards list the same cards from it.
  The rows follow the pick's order, and a card with nothing to do now comes
  last.
- **A card is in progress while acquiring, consolidating or lapsed.** A
  graduated card with a review due stays graduated. The card counts as Kept
  in its row, in the counts and on its page.

## Every visit

- **Suggested for you lists up to three of the Cards page's suggestions.**
  The hero's card and the started cards are left out. The heading links to
  every card, as `All N cards →` with the count of cards listed. The link is
  unpadded text on the heading's line, ending at the list's right edge. Its
  height stays within the heading's line, so the gap above the list is the
  same as under any heading. With no suggestion left the section is hidden.
- **Fundamentals shows the Algorithms module's row**, titled `Algorithms
  Fundamentals`. Before the module's first answer the row offers a
  refresher: one sentence and the question count, with no due count and no
  bar. After it the row shows the next topic, the progress and the counts,
  and the due count only while it is above 0.
- **The board is read before anything below the header is drawn.** A held
  hero keeps its space while the board loads, so the first visit and the
  pick never replace each other on screen.

## The card rows

Overview and Cards draw each card in one row component, `CardItem` on the
web and `CardPanel` on the phone, from `cardItems` in `packages/core`.

- **Every row is two lines on two columns**: the text on the left and a
  right-aligned slot on the right. A long name wraps under itself and keeps
  the slot on the row, at phone width too. A reader scans the counts down one
  edge, as on the problem listing.
- **A card not started reads its name and `7 problems` on line 1, and its
  description on line 2 across both columns.** The count is the size of the
  ladder a start would draw, as `../../../../api/pick.md` gives. A card that
  builds on others ends line 2 on `· Builds on <name>`, each name in medium
  weight and opening its own card. Line 2 wraps and is never cut off.
- **A started card reads its name and its stage marks with the stage's name
  on line 1.** Line 2 holds what happens next, and the rungs solved on the
  right, as `Next: Harbour Crane Shifts` beside `3 of 7 rungs`.
- **The next part names the card's next step.** A step that can be done now
  is named before a wait. A card with no step and every check unopened shows
  `Check opens <when>`. A card with neither leaves line 2's text blank.
- **The day a check opens is counted in calendar days**, as `in 2 days`,
  `tomorrow` or `today`. A check more than two weeks away shows its date,
  as `14 Dec`. A learner reads a near wait faster as a count than as a date,
  and a count past two weeks is harder to place than the date.
- **A kept card shows no rung count.** Its line 2 reads `Review due: <form>`
  while a review is due, and `Last studied <when>` otherwise. The rungs no
  longer move a kept card.
- **The row draws no progress bar and no ability.** The rung count already
  reads as text on the right. The technique's ability reads on the phone's
  technique screen, as `../../../../api/mastery.md` gives.

## The right column

The right column is the Rail and Panel that Problems uses for its progress.
In a narrow window it follows the main content. The phone shows it as the
last section.

- **On the first visit the column explains the four stages.** Each stage's
  row shows the stage marks filled up to it, its name and one line.
- **After the first visit it counts the cards.** It shows the cards kept out
  of the total, a bar, then the counts Learning, Waiting, Ready to check and
  Not started. A lapsed card counts as Ready to check. Every card counts at
  one stage, so the counts and the kept cards add up to the total.

Problems at `/algorithms/problems` keeps the technique and difficulty
filters, and offers the timed challenge. Cards at `/algorithms/cards`
keeps the existing card list.

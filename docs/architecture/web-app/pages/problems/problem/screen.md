# The problem screen's layout

The strip, the panes and the area under the editor of the page at
`/algorithms/problems/:problem_id`. `README.md` in this folder gives the
page's behaviour: its path, the timer, the runs and the submissions.

## The context strip

- **A strip under the toolbar names where the problem was opened from.** A
  problem opened from a card reads the card's title, the problem's place on
  the ladder as `Rung 3 of 4`, a progress bar of the required rungs, and
  `2 of 3 required solved`. The page reads the card again after each
  submission, so a solve moves the count at once.
- **A problem opened outside a card reads `From the board`**, `From the
  problems` or `From` and the technique. The board and the listing add
  `Practice outside a card. The technique shows after you solve.` The page
  names no technique before the solve, so the strip says when it will.
- **The strip's right end counts the current session's submissions**: it
  reads `Attempt 2` before the second, and `Solved on attempt 2` once one
  solved. The count reads the rows the submission list marks as the current
  session's. A test run mints no attempt, so the count leaves it out.
- **On a phone the strip wraps to two lines**, so the card's title is never
  cut to fit the counts.

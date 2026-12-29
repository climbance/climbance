# The goal of a challenge

A panel above the canvas says what a challenge asks for. It holds the
scenario's description, its goal and the goal's requirements.
`web/src/lab/Goal.tsx` draws it.

- **The panel starts open**, since the goal has to be read before the work
  starts.
- **Each requirement is a line of its own**, so that no condition hides in a
  paragraph. The start screen shows the goal alone.
- **A folded panel keeps one line, with the start of the goal.** The canvas
  gets the height back, and the user still sees where the goal is.
- **The browser keeps the fold, per lab.** A new lab opens with its goal shown.
- **A phone shows the whole goal, and scrolls the page past it.** The canvas
  keeps a height the parts fit in. A wider screen scrolls a long goal inside
  the panel.
- **The top line holds the [Check](check.md) button and the verdict**, folded or
  open.
- **A finished challenge carries a mark in the top line**, folded or open. A lab
  is finished once a check of it passed, and stays so after an edit or a failed
  check. Another lab of the same challenge starts unfinished.
- **The panel then says so in its last line, and offers what to do next.** The
  [report](check.md#the-report) is hidden behind an open part, and on a phone
  behind a tab. The lab stays open to work in.
- **The next challenge is the first unfinished one after this one in the
  [order](../../../content-repo/challenges.md#the-order)**, then an earlier one
  that was skipped. The open lab is offered once every challenge is finished.
- **An open lab shows no panel**, since it has no goal. A lab whose scenario is
  gone shows none either.

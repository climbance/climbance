# A technique

The page at `/algorithms/techniques/:technique` and the phone's Technique
screen show the cards and practice problems for one technique.

- **A technique's page lists its cards, then its problems, on both clients.**
  The cards are those teaching the technique or a narrower one, each as its
  row on the cards list reads. Web rows show a short description, a progress
  label when relevant, and links to background cards.
- **A technique no card teaches lists its problems alone.** A problem can
  use a technique before any card teaches it.
- **On the web, a problem's row reads as its row on the problem listing.**
  The row shows the title, the attempts while unsolved, a check
  once solved and the difficulty. The row names the techniques only once the
  problem is solved, as the listing does with its switch off.
  `techniqueProblemRows` in `packages/core` builds the rows. One problem then
  reads alike wherever it is listed.
- **A problem's row on the Technique screen opens the phone's Problem
  screen.** The screen reads the problem's record: its title, difficulty,
  techniques, the counts the user reached on it, and its cards, then the
  statement. Serving the statement mints nothing, so the phone reads a problem
  as the web does.

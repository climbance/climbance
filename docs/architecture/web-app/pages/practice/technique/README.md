# A technique

The page at `/algorithms/techniques/:technique` shows the cards and practice
problems for one technique.

- **A technique's page lists its cards, then its problems.** The cards are
  those teaching the technique or a narrower one, each as its row on the
  cards list reads. The rows show a short description, a progress label when
  relevant, and links to background cards.
- **A technique no card teaches lists its problems alone.** A problem can
  use a technique before any card teaches it.
- **A problem's row reads as its row on the problem listing.** The row shows
  the title, the attempts while unsolved, a check once solved and the
  difficulty. The row names the techniques only once the
  problem is solved, as the listing does with its switch off.
  `techniqueProblemRows` in `packages/core` builds the rows. One problem then
  reads alike wherever it is listed.

# A card

The page at `/algorithms/cards/:slug` and the phone's Card screen: a card's
trigger, its
brief and its templates, its ladder and probes, and the press starting its
run. `../../../../content-repo/cards.md` gives the card, and
`../../../../flows/starting-a-card-run.md` and
`../../../../flows/solving-a-rung.md` the flows a card starts.

- **The phone's card reads its ladder and its probes as the web's does.** A
  rung and a probe each open the phone's Problem screen, named by the card,
  and the sitting it opens returns to that card.
- **The phone starts a card's run from the bar at the bottom of Card.** The
  run is the card's act until one is open, and the note above the press
  says the ladder counts from it. On a locked card the note names the required
  cards not yet met, and the press is disabled, as on the web. Starting draws
  the probes and opens the run on both clients, and the sittings it counts are
  sat on either. Once a
  run is open the bar holds the next rung, and the run's progress and its
  recall read at the top of the card, as on the web.
- **The card links `Judge <title>` and `Fill <title>` below its top panel,
  before and during a run.** The judging link opens
  `/algorithms/drills/judge?card=<slug>` and
  the filling link opens `/algorithms/drills/fill?card=<slug>` . Each exercise
  then serves this
  card's forms alone. The phone's Card carries the same two presses.

## Reading and continuing a card

- The trigger, brief and ladder are available before a run starts.
  Templates show their trigger and the form's line count until Reveal
  opens the form and notes. Each rung names the templates it covers, and
  the card calls out core templates with no matching problem.
- A run adds ladder, recall and probe progress. The next rung is the first
  unsolved required rung, or the first unsolved rung if all required rungs
  are solved. After every rung is solved, the action is hidden. Probes are
  listed apart from the ladder and an attempted probe remains linked.

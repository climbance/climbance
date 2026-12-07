# A card

The page at `/algorithms/cards/:slug` and the phone's Card screen: a card's
trigger, its
brief and its templates, its ladder and probes, and the press starting its
run. `../../../../content-repo/cards.md` gives the card, and
`../../../../flows/starting-a-card-run.md` and
`../../../../flows/solving-a-rung.md` the flows a card starts.

- **The phone's card reads its ladder and its probes as sections.** The web
  reads each rung under the forms it practises and the probes in its panel.
  A rung and a probe each open the phone's Problem screen, named by the card,
  and the sitting it opens returns to that card.
- **The phone starts a card's run from the bar at the bottom of Card.** The
  run is the card's act until one is open, and the note above the press
  says the ladder counts from it. Starting draws
  the probes and opens the run on both clients, and the sittings it counts are
  sat on either. Once a
  run is open the bar holds the next rung, and the run's progress and its
  recall read at the top of the card, as on the web.

## The steps of a run

- **A started card shows its card step on a strip of four: Learn, Wait, Check
  and Kept.** The strip marks the steps passed, the current step and the
  steps ahead, and one line under the strip says what moves the card on. A
  state name alone left a learner unable to tell why a card was not done.
- **Learn is the acquiring card.** The line counts the required rungs solved,
  since the solve of the last required rung ends the step.
- **Wait is the consolidating card none of whose spaced checks has opened.**
  The line says when the first check opens, since a recall before that day
  graduates nothing. It counts the days as the card rows do, and
  `../../practice/board/README.md` gives the wording.
- **Check is the consolidating card with a spaced check open or owed, or with
  nothing left but a probe.** The line counts the forms to recall, and names
  the probe while none is solved.
- **Kept is the graduated card.** The line gives the day the next recall
  falls due, since a kept form is still reviewed.
- **A lapsed card stands on Check, with Kept unmarked, and its row names the
  step Check again.** The strip keeps its four names, since a longer name
  wraps in the desk's right column. The line names the form the failed review
  missed and the day of the failure, then the spaced check the failure
  reopened. Without the cause, a card leaving Kept reads as an error of the
  page.
- **`packages/core` computes the step and the line from the card's status.**
  `../../../../api/card-states.md` gives the status, which a card's page and
  a card's row both carry, so both clients show one step for one card.
- **The web's card shows the strip in its panel, and a started card's row
  shows the strip with the step's name.** A row has no room for the line,
  and the card's page is one press away.
- **A card not started shows no strip.** The page's act is the start, and a
  strip of four unmarked steps would read as progress not made.

## The web's panel

- **A started card's right column holds one panel**: the strip, the step's
  goal, one next act and the counts. The goal reads as a heading with at most
  one bar. One filled press names the next act, and one outlined press
  offers the other way on. A muted line counts the rungs solved, the forms
  recalled, the probes drawn and any lapse. The reader sees what the step
  asks for before what the card holds.
- **Learn's bar counts the required rungs solved, and its press opens the
  next rung**, named above the press. The ladder names the rung, since the
  status's `next` names a spaced check and never a rung. The outlined press
  offers a recall.
- **Wait has no bar and no filled press.** Its line gives the day the next
  check opens and the days until then. A recall before that day is a review,
  which moves the check later, so the line says so and the outlined press
  reads "Recall a form anyway".
- **Check's bar counts the spaced checks passed.** A form has passed once it
  was recalled and no check of it is waited for. A pass needs a recall rated
  Good, and any review gives the form a check.
- **Check's press recalls the form whose check is open, else a form never
  recalled, else solves a probe.** While a form and a probe both wait, the
  outlined press offers the probe.
- **A lapsed card's panel stands on Check.** Its goal asks for the missed
  forms again, and its line names the form missed and the day.
- **Kept has no bar and no filled press.** Its line gives the day the next
  recall falls due, and the outlined press offers a recall.
- **The probes read as dense rows at the panel's foot once a run drew
  them**, each with its difficulty, and a check once solved unaided since the
  run began. Graduation counts a probe by the same rule.
- **`packages/core` computes the panel from the card's status**, as it
  computes the step.

## The web's layout

- **The web's card opens on its explanation as one panel.** The trigger,
  "When to reach for it", reads beside the brief's Out of scope, "When not
  to", and the brief's Core idea reads under both. A reader weighs when to
  use the technique against when not to before reading its forms. Without an
  Out of scope section the trigger takes the panel's full width.
- **The web's card lists its forms as a grid of form cards, two to a row,**
  one per template in the authored order. A form card's strip names the
  form's number and how its recall went on one line. The strip already names
  the form, so the recall reads without its verb, as "2 days ago · passed · 1
  hint". The form's tags, optional and procedure, take a second line only
  when the form has one. Its body gives the form's
  title in the heading role, its trigger and the subtopics it cites. The
  heading role sits under the section's headline, so the form reads as a part
  of the Forms section. An optional form also reads
  the brief's Open section, as the hard form it answers. With no optional
  form, the Open section reads below the forms.
- **A form card lists the rungs that practise the form under "Practised
  by".** A rung covering two forms reads under both, and a form no rung
  practises reads as a gap. A reader then sees the problems for a form beside
  the form itself.
- **A form card's reveal and recall press sit at its foot.** Revealing a
  form opens its code and notes under the press, and the card then spans
  both columns of the grid. Code wraps at every few words in half a row.
- **A collapsed form card keeps its own height.** A row of the grid does not
  stretch a card to its taller neighbour, so a short card leaves no blank
  space above its press.
- **"Before you solve" follows the forms**, with the brief's Mental model
  beside its Decision axes in one panel, each in full. A column hides when
  its section is absent, and the section hides when both are. The reader
  meets them as reference for the solve, after the forms they describe.
- **"Before you solve" links to the subtopic naming the card's technique**,
  the primary module's first, as "Complexity and more: <subtopic> in
  Knowledge →". `card-author` puts the complexity and the pitfalls in that
  subtopic's concepts rather than in the brief. A subtopic a form cites is
  the Python the code rests on, so the link does not take it. With no such
  subtopic the link is left out.
- **`packages/core` reads the brief by the five sections `card-author`
  names**: Core idea, Mental model, Decision axes, Out of scope and Open.
  Text before the first heading reads with the Core idea. A section under
  another heading reads below the forms, so no authored text is dropped.

## Reading and continuing a card

- **On a desk the explanation, the forms and the reference read in the
  block, and the act in the right column.** The right column holds the start
  or the panel. It is short, so it stays in view while the forms scroll.
- **Under 72rem the panel reads under the explanation, above the forms**,
  and the forms grid reads one form card to a row. The act then comes before
  the forms it practises, after the trigger that says when to use them.
- **A rung and a probe read as a dense row**: one line holding a status
  mark, the title, then the tags at the right edge. A half-width form card
  and the right column have no room for the listing's note and counts. A
  check marks a rung or a probe solved since the run began, and an arrow the
  rung next. An attempt alone carries no mark, since only a solve moves the
  card on. A row with no mark keeps no room for one, so its
  title starts at the row's edge.
- **A dense row's tags are an optional rung's tag and the difficulty.** A
  rung is required unless tagged, so required carries no tag. The title wraps
  to two lines at most, and the tags stay on its first line.
- **The next act's object reads on a line of its own, over its press.** A
  title inside the press ran past the right column.
- **The web's card has no section bar.** The page holds four parts, and the
  panel stays in view, so a jump between parts saves no scrolling a reader
  needs.
- The explanation, the forms and their rungs are available before a run
  starts. A form shows its trigger and the form's line count until its
  reveal opens the form and notes. A form no problem practises is called
  out as a gap.
- A run adds the panel, the rungs' marks and the probes. The next rung is
  the first unsolved required rung, or the first unsolved rung if all
  required rungs are solved. After every rung is solved, Learn's press is
  hidden.

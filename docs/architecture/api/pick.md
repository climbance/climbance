# Pick

The board serves one pick: the next act the schedule names for the user. The
user may take it or pick anything else the board offers. `predictions.md`
gives what each pick stores as the user takes it.

## What a pick names

- **The pick reads three folds**: each template's FSRS state, each card's
  state with its next spaced check or recall, and each technique's mastery.
  All three are derived on every read, so the pick is too, and nothing stores
  it but the prediction each pick makes.
- **A pick names a template and the act that reviews it.** The act is a
  recall of the template, or a sitting on a problem written for it.
- **A spaced check is served as a recall.** Graduation reads a recall rated
  Good, as `card-states.md` gives, so a check served as a sitting could never
  graduate the card.
- **A graduated template's due review is served as a sitting**, on a problem
  written for the template that the user has not solved. A sitting reviews the
  form in use on a statement the user has not seen, where a recall reviews
  reproducing it. A template with no such problem is served as a recall.
- **A failed sitting aims the pick at the form it missed, through the card's
  lapse.** A failure that missed the form lapses a graduated card, as
  `card-states.md` gives, and the pick serves the template's spaced check as
  a recall. The check opens at least three days after the sitting. A problem
  written for the template is served at its next due review, once the card
  graduates again.
- **A failed sitting that held the form aims nothing.** Its last attempt is
  labelled `syntax` or `speed`, or carries no label and a measured `slip`
  diagnosis. The card stays graduated, and its next due review is again a
  problem. The Again still enters FSRS, since the rating reads the attempts
  alone, so that review comes sooner, as `template-schedule.md` gives.
- **Before graduation a failure aims nothing either.** An acquiring card
  offers the failed rung again. A consolidating card reads its check from the
  new review.
- **The card state reads a diagnosis only from a measured configuration, at
  the baseline prompt.** A configuration is measured once its baseline column in
  `climb diagnose score` reads 10 verdicts on the `syntax` row or the slip
  mutants. `MEASURED` in `climb.diagnoser` names each measured configuration
  with the digest of the system prompt it was measured on. A pick acting on an
  unmeasured cause would aim practice on a guess. A tool's column is measured
  apart, so a verdict given a tool is not read.
- **On 2026-11-24 the default configuration was measured.** Its baseline named
  `slip` on 78% [63–89%] of 37 slip mutants, and `form` on 90% [84–94%] of 125
  labelled mutants, over the local store.
- **Ties break on the lowest recall probability, then the shallowest card,
  then the lowest ability, then the slug.** Recall probability ranks the form
  closest to being lost. Depth then serves a form other forms build on before
  the forms above it. A technique with no game comes before every ability,
  since the technique has the least practice behind it.
- **The board offers everything beside the pick.** The cards to continue,
  the suggested cards and the Algorithms module stay listed, as
  `../web-app/pages/practice/board/README.md` gives. The pick sits above them,
  so a user who declines it picks as before.
- **A technique with no template keeps the board's staleness order.** No
  template means no FSRS state, so the schedule has nothing to rank it by.

## The order of the offers

The pick offers by card state, in this order, and serves the first offer the
user's cards hold.

1. An owed spaced check, on a consolidating card or a lapsed one.
2. An open spaced check, on a consolidating card or a lapsed one.
3. A graduated template's due review, overdue or not.
4. An acquiring card's next rung, or a consolidating card's probe.
5. A new card, only below the cap and only while no check is owed.

- **An owed check comes first.** The check tests whether the form survived
  the gap after study, and each further day moves it toward a second
  acquisition. A check that is open but not owed can wait a day, so it comes
  second.
- **A lapsed card is offered again through its checks.** Each template rated
  Again since graduation waits for its own check, and the card graduates
  again on those recalls alone, as `card-states.md` gives.
- **A due review comes before a rung.** A graduated form decays while it
  waits, and a ladder picks up where it stopped.
- **An acquiring card offers its first unsolved rung**, required rungs before
  optional ones, in the ladder's order, a skipped rung after the rest. The
  ladder's opening easy rung counts as required in that order alone, so it is
  offered first while unsolved, and the card state still ignores it. The
  ladder follows the card's template order. `../flows/solving-a-rung.md`
  gives both.
- **A consolidating card with no valid probe solve offers its next unattempted
  served probe**, ranked with the rungs. A probe needs no wait.
- **A consolidating card waiting for its check offers nothing else.** Its
  rungs are solved, and its check has not opened.
- **A new card is the shallowest unlocked card not started**, as the board
  already lists them. The cap and an owed check both hold it back.
- **An owed check freezes new starts, and an overdue review does not.** An
  owed check is study left unfinished, and a new card would split the days
  that finish it. An overdue review is decay risk on a form already kept, so
  it ranks by its recall probability and holds nothing back.

## Each card's next step

- **Each started card's next step is the card's first offer in the pick's
  order.** The engine sends it on the listed card as `next_step`, with its
  place among every offer as `next_step_order`. Overview and Cards read the
  same field, so a card's row and the pick never disagree.
- **A step that can be done now comes before a wait.** A consolidating card
  waiting for its check still offers its probe, and its row names the probe.
  A card with no offer has no step, and its row says when its check opens.
- **A new card's start is no step.** Starting a card is a choice among cards,
  which Suggested for you offers.
- **`continue_studying` marks a card in progress, or a graduated card whose
  next step is a due review.** Continue studying lists the marked cards, on
  Overview and on Cards. The mark leaves the card state unchanged, so a
  graduated card with a review due still counts as graduated.
- **Continue studying orders its rows by `next_step_order`**, the order the
  pick would serve them. A card with no step comes last, the most recently
  studied first.
- **The board still sends the up to three offers under the pick as
  `offers`**, for phone builds that list them. No current client lists them:
  each one is a started card's next step, or a later offer on the same card.

## The in-flight cap

The in-flight cap bounds when the pick offers a new card.

- **The pick offers a new card only while fewer than two cards are in
  flight.** Two is the limit the author's earlier drill board held. Each card
  in flight needs work on the day it is open, and more than two split each day
  between too many forms.
- **A card is in flight while it is acquiring, or consolidating with its
  spaced check open or owed.** Each needs work now: a rung to solve, or a
  recall to make.
- **A consolidating card waiting for its check to open holds no slot.** Its
  next act is days away. Counting it would leave those days idle, and the next
  card's ladder fills them instead.
- **A graduated card and a lapsed card hold no slot.** A graduated card is
  done. A lapsed card needs recalls alone, which the pick offers beside a new
  card.
- **The cap is folded from the card states on every read**, and nothing stores
  it.
- **The cap bounds the pick, and a start by hand stays open.** The card's page
  starts a run whatever the cap reads, since the user chose that card.

## A card's rung count

- **A card not started carries `rungs`, the size of the ladder a start would
  draw.** The row of a card not started reads it as "7 problems". A started
  card carries no `rungs`, since its status's ladder holds its own count.
- **The count is taken once per `corpus_version`, as a learner with no log
  draws the ladder.** The API process keeps it until the version moves. So
  every user shares one count, and a request reads no ladder rows for it.
  Building each user's ladders for the cards not started cost 13–16 ms per
  request, as `README.md` `## Corpus reads` gives.
- **A user's own ladder can differ from the shared count by a rung.** The
  user's attempts choose which problem holds each form's rung. Two forms whose
  chosen problems are the same share a rung. A form's chosen problem being
  easy decides whether the easy rung is added.

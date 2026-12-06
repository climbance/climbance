# Card states

A card state says how far one user's study of one card has gone. Each card
stands in one of five: not started, acquiring, consolidating, graduated or
lapsed.

## The five states

The diagram is generated from the `card-state` machine in `../model.toml`.
Each arrow is one change of state, labelled with the event causing it.

<!-- generated from model.toml by `just model-views`, never edited: states -->

```mermaid
stateDiagram-v2
    state "not started" as not_started
    state "acquiring" as acquiring
    state "consolidating" as consolidating
    state "graduated" as graduated
    state "lapsed" as lapsed
    [*] --> not_started
    not_started --> acquiring: a run opens
    acquiring --> consolidating: the last required rung is solved
    acquiring --> graduated: the last required rung is solved, with no form to recall and a probe solved
    consolidating --> acquiring: a required rung joins the ladder unsolved
    consolidating --> graduated: every form is recalled after its spaced check opened, and a probe is solved
    graduated --> lapsed: a recall fails, or a sitting fails and missed the form
    lapsed --> graduated: every lapsed form is recalled after its spaced check opened, or the failed sitting is solved or read as holding the form
```

<!-- end of the generated states -->

- **The fold makes no change of state the diagram lacks.**
  `tests/test_card_state_machine.py` holds one log per arrow, and replays
  generated logs of runs, attempts, recalls, labels, diagnoses and a rung
  joining. A change of state outside the machine fails the test. A rung or a
  probe leaving the ladder is not replayed.
- **A card state is one user's.** The card is global and the log is private,
  so two users studying one card read two card states.
- **A card state is derived on every read and never stored.** The card run
  holds only the start and the probes, and ladder progress and recall state are
  folds already. A stored card state would copy those folds, and the copy
  drifts once the corpus moves under the ladder.
- **Not started: the user holds no card run for the card.** Reading a card
  mints nothing, as `../flows/starting-a-card-run.md` gives, so a card read and
  never started stays not started.
- **Acquiring: a run is open, and some required rung has no solve since the run
  began.** The ladder teaches the form with the card in view, and a solve from
  before the run counts for nothing, as [`card-runs.md`](card-runs.md) gives.
- **Consolidating: every required rung is solved since the run began, and the
  card has not graduated.** A solved ladder shows the form was reached with the
  card in view. It does not show the form is kept, so the card waits for a
  check spaced after the ladder.
- **The solve of the last required rung opens consolidating.** Each template's
  spaced check is then read from the template's reviews, which include the
  ladder's sittings.
- **Graduated: the graduation rule held, and the card has not lapsed since.**
  The rule reads the solved ladder, a recall rated Good of every template that
  carries cases once its spaced check opened, and a probe solved subject to
  the retirement rule in [`card-runs.md`](card-runs.md).
  [`template-schedule.md`](template-schedule.md) gives the check. A card is
  done once it graduates.
- **Lapsed: a graduated card one of whose templates has had a review rated
  Again since graduation, by a failure that missed the form.** A form can be
  lost after the card graduated, and a card left graduated on a lost form is
  never offered again.
- **A failed sitting that held the form leaves the card graduated.** The
  sitting's last attempt is labelled `syntax` or `speed`, or carries no label
  and a measured diagnosis of `slip`. A self-label stands over a diagnosis. A
  slip is not a lost form, so a recall would ask for what the solver holds.
  The Again still enters FSRS, as `template-schedule.md` gives.
- **A failed recall, a `gap` or `rust` label, and an unlabelled undiagnosed
  failure each lapse the card.** With no evidence, the failure reads as a
  missed form. A label or a diagnosis given later can move the card from
  lapsed back to graduated, since the state is derived on every read.

## Graduating

- **A probe graduates a card when one of the run's probes was solved since
  the run began.** The probe tests whether the form is recognised, and a
  failed submission before the solve still found the form. So a solve on any
  submission of the sitting counts.
- **A probe solved before the ladder was finished counts too.** The probe
  reads recognition, which the ladder does not change. The spaced check reads
  retention, so graduation still waits for the check.
- **A card with no template that carries cases graduates on its ladder and a
  probe alone.** No form of the card can be recalled, so no spaced check
  exists to wait for. With the probe solved first, the solve of the last
  required rung graduates the card, and the card is never consolidating.
- **A restored solve and a solve on a defective problem graduate nothing.** A
  restored solve retyped nothing, and a defective problem's verdict decides
  something other than the form.
- **A run whose probe went unsolved graduates on a later solve of that
  probe.** A start draws one probe. The pick no longer offers an attempted
  probe. The card's Probes section opens a probe while the problem is served.
- **A lapsed card graduates again on recalls alone.** Each template whose
  review was rated Again since the card last graduated needs a recall rated
  Good once its spaced check opened. The check is read from that template's
  reviews, so it opens at least three days after the relearning step.
- **Only a template that carries cases lapses a card.** A lapsed card
  graduates again on recalls alone, and a template no case checks is never
  recalled.
- **A lapse asks for no new ladder and no new probe.** The ladder and the
  probe held at graduation, and a lapse shows one form lost, which a recall
  tests. The run's probes are already seen, and
  `../flows/starting-a-card-run.md` defers when a run is given a further probe.

## The ladder under a card state

- **Before graduation, a card state reads the ladder as it stands now.** A
  re-derived ladder holding a required rung the user has not solved returns a
  consolidating card to acquiring. The ladder is the truth the card state is
  folded from, so the card state follows the ladder.
- **A graduated card no longer reads the ladder.** Graduation asserts that the
  forms are kept, and a later generation run adds problems to a ladder rather
  than forms. Only a lapse moves a graduated card. A rung that joined after
  the graduation is left out whether or not the user solves its problem.
- **A rung carries when it joined the ladder**: the first template match
  placing it, which the generator writes at landing. No ladder is stored, so
  a card graduated under the rungs that joined before its graduation, and a
  required rung joining after it is left out of the card state.
- **A card state is not mastery.** Mastery is per technique and counts sittings
  and drills, as [`mastery.md`](mastery.md) gives. A graduated card raises no
  technique's reading, since `../content-repo/cards.md` keeps cards and mastery
  apart.

Deferred, since only use answers each:

- Whether a probe solved after the sitting's clock passed a limit still
  graduates the card.
- A lapsed template rated Again again after its own passing recall, while
  another lapsed template still waits. The card graduates again without
  reading that second failure, and only a failure after the new graduation
  lapses the card.
- The card state of a started card whose ladder holds no required rung, every
  core template being a gap.
- A core template added by a re-seed to a card that already graduated.

## The status a client reads

- **A card's status carries what the card still waits for**: each spaced
  check, whether a probe is left to solve, and each lapse with its form and
  the day of the failed review. The two clients compute the card step from
  the status, as `../web-app/pages/cards/card/README.md` gives. The card
  state alone names where the card is and leaves out the event that moves the
  card on.
- **A card's page and a card's row carry the same status.** One function
  folds the status for `/api/cards/{slug}` and for `/api/cards`, so the page
  and the row cannot show two steps for one card.

## Prerequisite progress

The board recommends a new card once the learner has met its prerequisites.
Learners can start any card directly. `../content-repo/card-graph.md` gives
the graph the board reads.

- **A required card is met when its ladder was solved, or a probe of its run
  was solved since the run began on a nondefective problem.** The ladder shows
  the form was reached with the card in view. A solved probe shows a user who
  already held the form and can skip the ladder.
- **A met card stays met through graduation and a lapse.** A lapse offers the
  lapsed card again and locks nothing above the lapsed card, since the forms
  above the lapsed card were studied and stay studied.
- **Met does not wait for graduation.** Graduation waits for a spaced check
  after the ladder, and a path gated on graduation would stall for days at
  every edge.
- **Prerequisite progress is derived on every read.** The engine reads the
  card runs, attempts and current graph to determine which cards are met.

Deferred, since only use answers each:

- Whether a card stays met once a re-derived ladder returns it to acquiring.
  Met reads the ladder as it stands, and the ladder at an earlier read is not
  kept.

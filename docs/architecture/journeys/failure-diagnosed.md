# A failure diagnosed and the next pick

A sitting ends unsolved, the engine reads why it failed, and the board's next
pick aims at the form the sitting missed. This page follows the
`failure-diagnosed` journey in `../model.toml`. It starts at a sitting ended
unsolved. It ends at the board serving a pick aimed at the form that failed.

`sitting.md` gives the sitting itself, from choosing the problem to the claim
and the label. This page starts where `sitting.md` ends. `../api/pick.md`
gives the rules of the aim, and this page cites it rather than restating
them. Each component below is named by its id in `../model.toml`.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Practise and solve](workflows.md#practise-and-solve) | Browse and pick an algorithm problem<br>Grade an algorithm submission<br>Record a technique claim and failure label<br>Diagnose a failure and select the next rep<br>Start and advance a card run<br>Recall a template<br>Execute untrusted learner code |
| [Evaluate and operate](workflows.md#evaluate-and-operate) | Evaluate or run diagnosis |

## 1. The label on the unsolved sitting

- **The review asks the claim and the label after the failed
  submission**, as `sitting.md` gives. The web asks them in a dialog from
  the submission's tab, and the phone in a sheet.
- **An unsolved attempt takes `gap`, `rust` or `syntax`.** `self-labels`
  stores the label. `../api/self-labels.md` gives what each mode means, and
  why `gap` and `rust` name different remedies.
- **An attempt that crashed on every case is asked for no label.** The
  attempt then carries a claim and no self-label, and step 2 is the only
  source of a cause for that attempt.
- **A skipped label stores nothing.** A label cannot be given later, as
  `../api/self-labels.md` gives, so a skipped label leaves the attempt to the
  diagnoser.
- **`card-states` reads the label on the sitting's last attempt.** A sitting may
  hold several failed attempts, and the last one ended the sitting.

## 2. The diagnosis, off the server

- **The diagnosis is written by `diagnoser`, in the command line the author
  runs off the server.** `climb diagnose attempts` reads every failed attempt
  with code, through the SSH tunnel to the store. `../cli/diagnoser.md`
  gives the call.
- **A failed attempt has no diagnosis until the author runs that command.**
  No schedule runs the command, and the engine on the server writes no
  diagnosis. A failure the user saw minutes ago therefore has none.
- **The author inbox's `diagnose attempts` row names the attempts due.** The
  row counts every failed attempt with code that the command would read, as
  `author-review.md` gives. Until the run, an unlabelled failure lapses a
  graduated card as a `form` diagnosis would.
- **A diagnosis names a cause: `slip` or `form`.** `slip` is the fault a
  `syntax` label names, and `form` is the fault `gap` or `rust` names.
- **A refusal or a reply cut short writes no diagnosis.** The call log keeps
  the request, so the attempt stays undiagnosed until a later run.
- **No page of either client shows the user a diagnosis.** The author pages
  list `diagnose` among the commands that stay commands, as
  `../web-app/pages/author/README.md` gives.
- **The pick reads a diagnosis only from a measured configuration, at the
  baseline prompt.** `../api/pick.md` gives the measure, and records that the
  default configuration was measured on 2026-11-24.

## 3. The schedule reading the failure

- **`template-schedule` reads the unsolved sitting as a review rated
  Again**, at the moment of its first submission. The sitting reviews a
  template only where its problem's `target_template_id` names one, as
  `../api/template-schedule.md` gives. A problem written for a technique
  reviews no template, and the pick then has no form to aim at.
- **The Again enters FSRS whatever the label says.** The rating reads the
  attempts alone, so a `syntax` sitting lowers the template's stability as a
  `gap` sitting does.
- **`mastery` scores the sitting for execution.** An unsolved sitting scores
  0, or 0.25 where its last attempt is labelled `syntax`, as
  `../api/mastery.md` gives. The score enters the technique's ability as a
  game result. The score reads no diagnosis, so an unlabelled sitting scores
  by its verdict alone.
- **`card-states` reads the failure through the card.** An unsolved rung
  leaves an acquiring card acquiring. On a graduated card, a failure that
  missed the form lapses the card, as `../api/card-states.md` gives. A
  failure that held the form leaves the card graduated.
- **Step 3 stores nothing.** The template's state, the technique's ability
  and the card state are each derived from the log on every read.

## 4. The board's next pick

- **The user returns to the board, at `/algorithms` on the web and the
  Algorithms tab on the phone.** The board serves one pick above its lists, as
  `../web-app/pages/practice/board/README.md` gives.
- **`pick` reads the three folds**: the template's FSRS state from
  `template-schedule`, the card's state from `card-states`, and the
  technique's mastery from `mastery`.
- **The pick aims at the form through the card's lapse.** A `gap` or `rust`
  label lapses the card, and so the pick aims at the target template. A
  `syntax` or `speed` label leaves the card graduated and aims nothing, since
  each label says the solver held the form.
- **With no label, the diagnosis decides.** A `slip` diagnosis leaves the
  card graduated. A `form` diagnosis lapses the card, and so does no
  diagnosis at all. A later `slip` diagnosis returns the card to graduated,
  and can only remove an aim the pick already served.
- **The aimed pick is the template's recall first**, served as the lapsed
  card's spaced check. The check opens at least three days after the failed
  sitting. A problem written for the template follows once the recall passes
  and the card graduates again. `../api/pick.md` gives both under `## What a
  pick names`.
- **The board row names the act**, such as `Recall: Lower bound` with a
  Recall action. The learner can choose a different activity.
  [Algorithms Overview](../web-app/pages/practice/board/README.md)
- **`predictions` stores what the pick expected once the user opens its
  act.** The record holds FSRS's recall probability and the technique's
  ability, as `../api/predictions.md` gives. A pick the board served and the
  user never opened stores nothing.

## 5. The recall the pick serves

- **The recall opens at `/algorithms/cards/:slug/recall/:template` on the web
  and on the Recall screen from Card on the phone.** `cards-and-recall.md`
  follows the recall itself, and `../flows/recalling-a-template.md` gives its
  rules.
- **The recall attempt is the template's next review.** `template-schedule`
  rates it Good, Hard or Again, and the next pick reads the new state.
- **A passed recall turns the aim to a problem written for the template**,
  one the user has not solved. That problem's sitting is the `sitting`
  journey again.

## Where the web and the phone differ

`../core-package/screens.md` marks the board and a recall `same` on both
clients.

- **The phone reads the board from the engine and keeps no copy.** With no
  connection the Practice tab says so, and no pick is served. The web needs a
  connection to the engine for the pick as well.
- **The phone does not ask a claim again once the sheet was left
  unanswered**, as `sitting.md` gives. An unsolved sitting on the phone is
  therefore more often left without a label, and the diagnosis decides its
  aim.

## What each step stores, and what reads it

| Step | Stores | Read later by |
|---|---|---|
| The label | a self-label on each asked attempt | `card-states`, for the lapse and so the aim; `mastery`, for the execution score; `diagnoser`, scored against it |
| `climb diagnose attempts` | a diagnosis per failed attempt, with its provenance | `card-states`, where no label stands and the configuration is measured; `climb diagnose score` |
| Each diagnosis call | a call in the call log | the author's spend page |
| Opening the pick's act | a prediction | a later calibration against the act's outcome |
| The recall | a recall attempt | `template-schedule`, as the template's next review; `card-states`, for a check |

`cards-and-recall.md` follows the recall into a card's graduation.

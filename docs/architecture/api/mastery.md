# Mastery

How well a user knows one technique, read as the technique's ability on the
contest scale. The engine computes mastery from the log each time it is
asked, and never stores it. So the rules below are the whole model of mastery.

## One reading

- **Mastery is one reading per technique: the ability, with its deviation and
  the count of games behind it.** `## The ability` gives the replay.
  A card's row shows the ability of the card's technique, as
  `../web-app/pages/practice/board/README.md` gives.
- **The mean of a technique's execution scores is no reading.** The mean read
  the same sittings as the ability and ignored each problem's score, so three
  solved easy problems read as 1.0.
- **A technique with no game has no reading.** The ability's start is a prior
  and says nothing about the technique, so a card's row shows no ability
  until a sitting counted.
- **No count of sittings gates the reading, since the deviation says how
  sure the reading is.** One game against a problem scored at the ability
  leaves a deviation near 250 points, and the row shows it beside the ability.
- **Mastery does not say which kind of practice a technique needs.** The card
  state says it, as [`card-states.md`](card-states.md) gives: an acquiring
  card needs its ladder, and a lapsed card needs a recall.
- **The formula is code, so changing it changes no record.** A new formula
  applies to every technique at the next read.
- **Each pick stores the prediction the formula made before the attempt.**
  That prediction is the only stored trace of mastery, and a later formula is
  compared with it.

## Beside mastery

Knowledge is read apart from mastery and enters no ability. `## Recognition`
gives the drill that would count recognition, which is not built.

- **Knowledge is counted from answers** to the questions the technique
  carries. `../core-package/knowledge/schedule.md` gives the answer and the
  question state it is replayed into.
- **A question carries the techniques its subtopic names**, as
  `../content-repo/modules.md` `## Techniques` gives. An answer counts toward
  each technique's parents as well, as a claim does, so an answer in `knapsack`
  counts toward `dynamic-programming`.

## The execution score

Execution is scored per sitting, and each score is one game the ability is
replayed from.

- **One sitting can hold several attempts, one per submission.** Scoring
  attempts would punish a user who submits often, though they solved the same
  problem.
- **A sitting with no submission scores nothing**: the user tried no solution.
- **An untimed sitting scores by its verdict alone.** It says nothing about
  how long the solve took, so any reading of speed comes from timed sittings.
- **A sitting scores for every technique its attempts used.** Those techniques
  come from the standing attempt claim, or from the problem's own techniques
  when no claim stands. [`attempt-claims.md`](attempt-claims.md) gives that
  rule.
- **A solve on the first submission scores 1, a solve after a failed
  submission 0.5, and an unsolved sitting 0.** After a failed submission the
  user sees the failing case, which helps them debug. The score reads the
  attempts through the first solve. These are starting values, and each moves
  only on what the stored predictions measure.
- **The self-label on the sitting's last attempt adjusts the score.** An
  unsolved sitting labelled `syntax` scores 0.25, since the user knew the
  form. A sitting labelled `gap` or `rust` scores 0 whatever its verdict,
  since the user did not write the form. An attempt without a label scores by
  its verdict alone.
- **A sitting with an assistance scores nothing, and a model-work item counts
  toward no recognition**: `../concepts/working-with-ai.md`.
- **A solve labelled `speed` scores as a full solve**, until the timed
  sittings say how slow a solve has to be to score less.

## The ability

- **The ability is a rating on the contest scale.** A problem's score is the
  contest rating at which a contestant solves the problem half the time. A
  sitting is read as a game against an opponent rated from the problem's
  score, so the ability and the score share one scale.
- **Each ability carries a deviation on the contest scale**, as a problem's
  score does. A technique with two sittings is far less sure than one with
  forty, and a card's row shows the deviation beside the ability.
- **The ability is replayed from the log on every read, and never stored.**
  The replay is Glicko-1 over the technique's sittings. Each sitting is a
  game against an opponent rated at its problem's standing score minus the
  practice gap, with the score's deviation as the opponent's. Every game
  weighs the same, however old, until fading is settled.
- **A rating period is one UTC calendar day.** Glicko-1 updates every game of
  a period from the rating at the period's start. A user holds a few sittings
  a day, and a shorter period changes little.
- **The ability at a moment reads every sitting ended by that moment.** The
  moment's own day counts as a period so far, so a solve moves the ability
  the user reads at once.
- **A sitting's game result is its execution score.** It scores 1, 0.5, 0.25
  or 0 by the rules under `## The execution score`. Glicko accepts a
  fractional game result, so the self-label and the failed submissions reach
  the ability.
- **A sitting on a problem with no score counts for no ability.** A game
  needs an opponent rating, and a problem labelled by the generator alone has
  none.
- **A score with no deviation is read as deviation zero.** A by-hand rating
  carries none, as `../cli/difficulty/README.md` gives, and its deviation is
  deferred there.
- **An ability starts at Glicko-1's defaults, 1500 with deviation 350.** The
  wide deviation keeps the start a weak prior, so the technique's own
  sittings soon outweigh it.
- **The deviation grows by a constant per period without a game**, so an
  unused ability widens again. The constant lets a deviation of 50 return to
  350 over a year of days.
- **A replay reads each problem's standing score now, not the score that
  stood when the sitting was held.** A problem is never edited, so a later
  rating of the same problem corrects an error in the earlier one. A
  recalibration therefore moves a user's past ability, and that cost is
  accepted.
- **Recalls and short exercises do not enter the ability**, for the reasons
  under `## What counts for nothing`. Whether a template's recall probability
  predicts a sitting better than the ability does is measured by the pick's
  predictions, as [`predictions.md`](predictions.md) gives.

## The practice gap

- **A practice sitting is easier than a contest.** The page names the
  technique before the statement, so recognition is given for free. A failed
  submission shows the failing case whole, and the timer pauses. Each of
  these raises the chance of a solve above the chance the problem's score
  describes.
- **The practice gap is a number of points on the contest scale.** A sitting
  is read as a game against an opponent rated at the problem's score minus
  the gap. The ability then estimates the user's rating under a contest's
  conditions.
- **The gap is 200 points, for every user and every technique.** The value is
  a guess. Fitting the gap needs sittings held under a contest's conditions,
  and the engine holds none.

## Recognition

- **Recognition is counted only from recognition drills.** The problem page
  lists the problem's techniques before the statement is served. So every
  sitting tells the user the technique, and no sitting tests recognition.
  Until the recognition drill is built, recognition has no evidence, and no
  page shows a reading of it.
- **A recognition drill counts for the techniques its problem carries.** The
  user describes the approach in words. The framing judge grades the
  description against the problem's canonicals, and that grade is the drill's
  result.
- **The judge's grades count only after the judge itself is tested** against
  drills graded by hand. A judge that accepts vague answers would raise
  recognition for exactly the techniques the user cannot spot. Grades written
  before that test are stored and ignored.

## What counts for nothing

- **Sittings and drills on a defective problem do not count**, solved or not.
  `problems.md` gives the reason for sittings. A drill on such a problem was
  graded against a statement that asks the wrong thing.
- **Recall attempts do not count toward mastery.** Typing a form from memory
  is neither spotting it in a problem nor solving a problem with it. The card
  shows recall progress on its own, as [`recall.md`](recall.md) gives.
- **Short exercises do not count toward mastery either.** A judgement item and
  a key line each come from a named template, so neither tests spotting the
  technique, and neither writes a solution. The board shows the judgement
  rates beside mastery, as [`short-exercises.md`](short-exercises.md) gives.
- **The execution score reads no diagnosis, even a measured one.** An
  unlabelled sitting scores by its verdict alone. An untested diagnosis would
  put a guess where the user's own answer belongs.

Deferred, since only use answers each:

- How old evidence fades.
- Whether the judgement rates enter mastery, once the stored predictions show
  whether a technique's judgement rates predict its ability.
- The execution scores beyond their starting values.
- Whether a solve labelled `speed` counts less than a full solve.
- Whether a measured `slip` scores an unlabelled sitting as `syntax` does.
- Fitting the gap, which needs sittings held under a contest's conditions.
- Whether recognition drills narrow the gap for the techniques they test.
- How a module outside the technique vocabulary, such as Python, enters
  mastery. Its questions carry no technique for a reading to be kept on.

# Recall

A recall attempt is one template reproduced from memory, with the hints taken.
The recall runs what the user typed against the template's cases, and stores
the recall attempt.

- **A recall attempt is not an `Attempt`.** No problem and no submission. No
  field keys a recall attempt to an attempt, so it is its own record, keyed to
  a card and a template.
- **The unit is the template, not the card.** A card's forms are learned and
  lost separately, and a card-level number would average them together and show
  neither.
- **The API accepts hints in order.** An attempt can carry no hints,
  `notes` alone or `notes` followed by `form`. The web trainer offers only
  notes before grading.
- **A hinted pass is not a pass.** Which hints were taken before succeeding is
  part of the record. Without that field, a decaying form scores the same as a
  fluent one.
- **Recall fluency is not solving fluency.** Reproducing a form cold is not
  recognising it unprompted, so recall fluency never stands in for mastery. The
  gap between recall fluency and solving fluency is the false fluency that
  blocked practice trains.

## Practice after a recall

- **A practice run is the form run again after its graded recall.** A
  `RecallPractice` record stores one: the code and how the cases went,
  keyed to a card and a template, with no hints. A learner who failed a
  recall may type the form again and run it before reading the form.
- **No schedule reads a practice run.** The recall attempt is the review,
  and a second run after it would rate the same memory twice. A pass in
  practice never changes the graded result, the card's marks or the spaced
  check.
- **Graded and practice runs spend the same recall allowance.** The API counts
  each run at admission, including while it is still running.
- **A recall's prompt carries the template's cases**, their arguments and
  expected values in order. A run's results name each case by its position
  in that list. The cases test the form and print none of it.
- **A wrong case keeps what it returned**, so the result sets the returned
  value beside the expected one.

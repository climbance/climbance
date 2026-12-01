# Card runs

Studying a card is an explicit act, not a state the system infers.

- **Starting is explicit**, because the ladder is measured from the start. A
  ladder problem solved before the card began does not count toward the
  ladder. The card teaches the form, and having solved the problem once is not
  having studied the form.
- **The run holds what the start produced**: when the run began and the probes
  it was given. Later probes append rather than replacing the set, so what was
  offered and when stays readable.
- **Retirement removes a probe from the pick and the card's practice list.**
  The run keeps the assignment as history. A solve on a problem retired as
  `copied` still counts because the verdict is valid. A defective probe's
  verdict grants no credit.
- **A run whose assigned probes are all retired can graduate on the ladder
  and spaced checks alone.** Graduation still requires an eligible solve
  while the run has a served probe. A retirement appends no replacement.
  The `probe-retired` count in `climb seams` retains these historical
  assignments, which no longer offer the retired problem.
- **Derived from the run, never stored**: ladder progress, recall state per
  template, and the card state [`card-states.md`](card-states.md) gives.

# Attempt claims

A claim names the techniques one solution used. Keeping claims separate
from attempts lets either writer revise a judgement without changing the
submitted code.

## Writing a claim

- **The user can claim their own attempt** through
  `POST /api/attempts/{attempt_id}/claims`. Each revision appends the full
  set of techniques selected from the problem's candidates. The request
  requires a confidence level. Older claims can lack one.
- **A decline is explicit.** Set `declined` with an empty list when none of
  the candidates applies. Skipping writes nothing.
  The [problem page](../web-app/pages/problems/problem/README.md)
  shows the result without asking for a claim.
- **The author can review eligible attempts** with
  `climb claim attempts --by-hand`. A user claim can correct a machine
  claim and serve as evaluation evidence. `informed_by` stores the call ids
  behind the answers the reviewer saw. The [eval set](../cli/eval-set.md)
  explains why the blind pass matters.
- **The [classifier](../cli/classifier.md) records its provenance** so a
  later pass can identify stale machine claims. A failed call writes none.

## Which claim stands

The latest claim by creation time wins within each source, with append
order breaking ties. A user claim always takes precedence, even if a
classifier answered later.

[Mastery](mastery.md) uses the standing claim's techniques. An absent or
empty claim falls back to the problem's current techniques. A decline thus
blocks a classifier override but still allows fallback. Resolving on read
picks up corpus corrections, at the cost of sometimes crediting a technique
only the canonical solution used.

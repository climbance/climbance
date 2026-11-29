# Keys written from premises, run on the witness

This file gives the method and the result of one measurement: how often the
witness core overturns, refuses or confirms a trade-off key written from an
item's premises alone. `design-witness.md` beside this file gives the core
and its acceptance rule. Every verdict here is about the item's stated model,
never about real systems. "Wrong" means wrong under the stated model.

## Method

- **Fifty items in thirteen families, written before any run.** 32 are
  classic, such as a cache-aside against a read replica or one shared queue
  against separate queues. 18 serve a model, such as a batch size, a prefix
  cache or a retrieval pipeline's capacity. Each family varies its load and
  its capacities across three to six items.
- **Each item's prose is generated from the numbers its designs are built
  from.** The model writing a key reads the same model the witness runs. The
  hash of the fifty items was recorded before the first run, and no item was
  dropped or changed after one.
- **A model writes each key, blind to the witness.** Codex, `gpt-6.2-astra` at
  medium effort, with a read-only sandbox, is told to reason as a textbook or
  a rubric does and to run no code. Its logs show no command run. The prompt
  asks for design A or B.
- **The model declined 22 of the 50 items**, saying both designs or neither
  met the bound. A second pass asked the same 22 again, adding that a
  textbook prints one design either way. The book key of an item is its first
  key, or its second where the first gave none.
- **The witness runs each item under the acceptance rule**: 20 seeds, a 95%
  interval inside or outside the bound, and each premise moved to 80% and to
  120%.
- **A key is confirmed when the witness holds its design, overturned when the
  witness holds the other, and refused when the witness holds neither.**
  Intervals are Wilson's at 95%.

## Result

Read on 2026-11-30. `research/witness_overturns.py` in the plan's repository
runs it, and its outputs sit beside it in `research/witness-overturns/`.

| Over the 50 book keys | Count | Share | 95% interval |
|---|---|---|---|
| Overturned | 0 | 0% | 0% to 7% |
| Refused | 46 | 92% | 81% to 97% |
| Confirmed | 4 | 8% | 3% to 19% |

- **The witness refused 33 items with no unique design at the stated
  premises.** In each, the two designs both met the bound, both failed
  it, or one was undecided. It refused 13 items whose key held at the
  stated premises and flipped with one premise moved by 20%.
- **In 9 of the 50 items, 18% (10% to 31%), the book key's design fails its
  bound at the stated premises.** Each is a refusal in the table, since the
  other design fails too. Such a key is wrong under the stated model. 8 of
  the 9 are keys from the second pass, where the model had first said neither
  design met the bound.
- **Of the 28 keys the model gave willingly, the witness confirmed 3 and
  refused 25.** It overturned none. 1 of the 25 named a design failing its
  bound, and 2 named an undecided design.
- **The classic and the AI-serving slices did not differ.** The witness
  refused 30 of 32 classic items and 16 of 18 AI-serving items.

## What the result means

- **A run seldom reverses a key a careful model computes.** The model used
  Erlang C, the M/D/1 wait and batch arithmetic on paper. It keyed the
  design the witness held wherever one design clearly separated.
- **A run's value is the refusal.** Premises written without a run mostly do
  not carry a unique key that holds when a premise moves by 20%. A book
  printing such a key states a fact its own numbers do not decide.
- **The refused share measures the items as much as the method.** One author
  wrote the fifty items from premises, as a book's author does, without
  checking which design separates. An author tuning items against the
  witness would get fewer refusals. That author would be writing keys with a
  run, as rule 37 asks.
- **The run also found a defect in an item's prose.** Item 31 does not say how
  least-connections breaks a tie, and the model named the gap. The core breaks
  a tie towards the first target. A served item states every rule the run
  depends on.

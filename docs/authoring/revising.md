# Revising a module's rules

How a module's own rules are revised once a written level shows a fault the
reviews passed. `concepts.md` gives how a module is written; this file gives
how its rules change when the writing goes wrong. It was drawn from the
revision of `sys-design` in November 2026, whose first level 0 read as code
tracing, and whose second slid back into arithmetic and edge-case puzzles.

## Why

A run's reviews judge each item against the rules it is given. When the
rules allow a fault, every review passes it, and a further review pass or a
fresh run of the same rules reproduces it. In `sys-design`, a full rerun of
level 0 under rules that fixed the questions alone gave the same share of
contrived questions, since the concepts and lessons the questions were
written from still carried the edge cases.

## The loop

1. **Sample every layer.** Read about 20 items each of the concepts, the
   lessons and the questions, drawn at random across the module, not the
   first subtopic. A layer judged from the one after it hides its own
   faults.
2. **Trace a fault to the layer that seeds it.** A question copies its
   lesson's setup, and a wrong choice its concept's misconception. In
   `sys-design`, 72 of 207 misconceptions carried an "even when" clause,
   which every question built from them had to state as a premise. Fix the
   seeding layer's rules, then the layers after it.
3. **Count what can be counted.** A fault with a mechanical signature
   becomes a module setting the check enforces: a prompt's length, the
   share of figure questions, a claim's length, a hedged misconception, code
   in a lesson (rules 38 and 39). The review is left with what only a
   reader can judge.
4. **Have the rules reviewed by another model.** Once narrowly, for
   contradictions, untestable rules, gaps and redundancy, and once broadly,
   as a practitioner judging whether the rules build the skill at all. The
   broad review in `sys-design` changed the unit of a concept and the
   question review, which no narrow pass would have proposed.
5. **Check coverage against a syllabus, never against the map.** A topic
   map generated under a scope statement inherits its blind spots. The
   `sys-design` map was generated as measurable relations under a scope of
   "components under a load", and dropped idempotency, transactions and
   restore. The module keeps a syllabus drawn from external sources, each
   item mapped to the subtopic owning it or to none.
6. **Regularize after several revisions.** Rules added one finding at a
   time overlap and contradict. Read the module's rules whole, give each
   rule one home, and order the sections as the stages run.
7. **Pilot before a full run.** Run three subtopics through every stage on
   a throwaway branch, chosen where the fault was worst, and read their
   concepts, lessons and about 20 questions. A full run follows only once
   the pilot reads right.

## What it costs

- **A pilot takes minutes, a full run hours.** Each iteration of the loop
  above is a pilot. A full rerun of a level is the last step, never a probe.
- **Rules change before a level is released, if they can.** A subtopic
  rewritten after its questions are served retires those questions, and
  every rule change after release multiplies that cost by the levels
  written.
- **A mechanical setting can fail the released level.** It is committed
  together with that level's removal on the run's branch, since the
  content's hook checks the module.

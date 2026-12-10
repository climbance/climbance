# Problem

A problem is a statement, its test cases and its solutions, written by the
engine. This file gives the problem record as generation writes it at landing.
`../../api/problems.md` gives how a landed problem is served and retired.

## The target

- **Generated, and that is the only origin.** The engine writes a statement,
  the test cases that decide it, a canonical solution and a reference
  solution.
- **The template names the form the problem must be solvable by.** Landing
  records it as `target_template_id` and writes the generator's match on
  the first canonical. The schema also accepts `target_technique`.

**Planned** generation by technique starts when a card's selector needs
a technique the template-aimed corpus cannot supply. A
paradigm or problem class can name a skill with no form to reproduce.
Such a target gives the generator no template match to assert. The matcher
identifies the forms and solution claims identify the techniques used.

## The record

- **Provenance is required.** A problem names what produced it, as any machine
  record does.
- **A problem's techniques are the union of the standing solution claims of
  its canonicals**, a view rather than stored truth. Adding a canonical can
  widen the set, and re-deriving is legal and expected. The reference and the
  naive solution are excluded, or the approach a form replaces would be
  credited to the problem. A canonical that sorts before it searches used two
  techniques, and only a solution claim names the second.
- **Never derived from templates or from the target.** A paradigm and a
  problem class have no form to type out, so templates reach about half the
  vocabulary, and a set folded from them would be capped by which cards exist.
- **The statement is stored, because a solver is served it.** A matcher also
  reads the statement beside the canonical it classifies. Required and
  non-blank.
- **Whether a statement gives its form away is not checked.** A statement can
  name its approach, or reuse the example its template's trigger names, and a
  solver who recognises the problem has not derived the form. A gate over the
  corpus for this is deferred. It needs
  a corpus to measure and a baseline no generator wrote, and a status the gate
  promotes to is an additive change when it comes.
- **A statement's example and cases are the engine's own.** The generator's
  prompt forbids reusing the example, the values or the wording of a published
  problem. A published question retold in the engine's own words is accepted.
  The screen site rejects a copy, and `README.md` gives where it runs. The
  screen answers from the model's memory, since no repo may hold a published
  example to compare against.

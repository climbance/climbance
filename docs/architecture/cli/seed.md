# Seed

The seed reads the authored files and writes the content tables. A re-seed
refreshes what the files still hold, and the log keeps every reference it
already made.

## Publishing content

From the engine checkout with the private repository at `content/`, run
`just diagrams-install` for modules containing Mermaid, then
`just seed-module <slug>` for each module the cards reference. The recipe
runs the authoring checks before writing the module to `DATABASE_URL`.

Run `uv run climb card check <card-slug>` on changed cards, then `just seed`
to publish the cards. A card needs its primary module and any cited subtopics
in the store. Check the JSON summary even on failure. A card batch can store
accepted cards and exit with a rejection for another card. A re-seed keeps
the identities of cards and templates with the same slugs.

Run `just seed-challenges` to publish the lab's challenges.
[Challenges](../content-repo/challenges.md#the-seed) gives what it refuses and
retires.

## Knowledge modules

- **A seeded row a log record references is retired, never deleted.** This
  holds for a module, a topic, a subtopic, a question and a lesson. A deleted
  row would leave its answers and marks pointing at nothing.
- **A retired question is never served and never counted.** It leaves its
  group and its coverage, and its answers stay readable.
- **A question's slug names one question for good.** A fixed typo or a
  clearer wording keeps the slug, and the seed refreshes the row.
- **A question asking something new takes a new slug.** The old answers
  answered the old question, and a new slug keeps them from counting toward
  the new one. The old slug is retired.
- **`climb module retire <slug>` retires the module in the database.** The
  command keeps its questions and lessons for log references and deletes its
  concept rows. It leaves the authored files in place. A later seed refuses
  the retired module even if the files contain entirely new questions.
- **A retired question slug is never reused.** Reusing the slug would
  attach the old answers to a different question.
- **The author decides which of the two an edit is.** The seed sees changed
  text and cannot tell a clearer wording from a different question.
- **The seed stores each concept of a module written by concept**: its slug,
  its level, its claim and its source, in the `concepts` table. The content
  browser shows a question's concept beside it, and the hosted engine holds no
  copy of `content/` to read the concept from. The snapshot leaves the
  concepts out, since no learner reads one.
- **A re-seed replaces a module's concepts whole.** No log record references a
  concept, so a concept removed from the files has nothing left to keep.
- **`climb module reverify` is the one command of this component that calls
  a model.** It runs each due `model_witness` on the module's panel through
  the calls, and appends the checks to the concept files in `content/`.
  `docs/authoring/concepts.md`, under `## Claims that depend on a model`,
  gives the rule it follows. `--only` limits a run to the claims it names.
- **The module check runs each trade-off claim's design witness on the
  witness core.** The core sits in this component's code, under
  `src/climb/knowledge/authoring/design/`, since only authoring runs it.
  `../concepts/design-witness.md` gives the core, and rule 37 of
  `docs/authoring/rules.md` the check.

# ADR 0001. Keep Playground in one modular application

**Accepted on 19 December 2026.** Implementation is **Planned**.

## Context

A learner investigating a failed search may open a lesson about ranking.
Returning to the same question requires the retrieved passage, the revision
that returned it and any unsaved changes in the editor. The learner already
has a session and a lesson reader in Climbance.

## Decision

Keep [Playground](../concepts/terms/ai-engineering.md) in the engine
repository. Load the workspace on demand in the existing web application.
Use one FastAPI application and one PostgreSQL database. A separate
[Playground worker](0002-execution-isolation.md) can execute learner code
independently of the API.

Playground owns the simulation, the lab's history and verification reports.
Algorithms owns submissions and verdicts. Knowledge owns lessons and review
scheduling. Each module writes its own records. Completing a Playground
project grants no automatic credit in another module.

Share identity, the editor, model transport and sandbox access. Use narrow
Python interfaces between modules and stable identifiers for links to
lessons.

Import checks enforce the boundaries on both sides. The import contracts in
`pyproject.toml` cover the Python packages. A lint rule in the web app covers
the TypeScript modules, since the Python contracts cannot read them.

## Alternatives

Separate applications would allow independent releases. They would also
need a way to share identity and restore the editor across applications.
A common grading engine would couple unrelated decisions about project
verification, submission correctness and recall.

## Consequences

One release can change the workspace and its API together. Changes to
shared facilities need regression checks for existing practice routes.
The API must check that the signed-in user owns the
[lab and its history](0003-run-replay.md) on every read and write.

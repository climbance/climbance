# Lab

The routes under `/api/lab`, which the
[lab's page](../web-app/pages/lab/README.md) reads.
[ADR 0001](../decisions/0001-one-application.md) gives why the lab is a module
of this application.

- **The routes are the `lab` feature.** [Sign-in](sign-in.md) gives how a
  deployment switches a feature on. Until then the routes answer the author
  alone, and a signed-in learner receives 404.
- **The feature check sits on the router**, so a route added later is guarded
  without a check of its own.
- **`/api/lab/starter` answers the code the editor opens on.** The starter code
  lives in the engine, and no store holds it.

## The import boundary

- **The lab imports neither Algorithms nor Knowledge.** An import contract in
  `pyproject.toml` forbids the submissions, the sittings, the mastery, the
  user's log and the knowledge packages.
- **`climb.runner.ai` is the one module of the runner allowed.** It relays an
  AI run through the broker. The rest of the package judges submissions.
- **The contract covers direct imports.** The shared `climb.api.context` reads
  the session through `climb.log`, which also holds the attempts. A contract
  over indirect imports would refuse the session check itself.

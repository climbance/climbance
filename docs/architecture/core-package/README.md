# Shared core

The web app imports one TypeScript package, `packages/core`, and keeps a look
of its own.

## Three layers

- **Three layers divide the code.** The rules live in the core, as one copy. A
  screen's labels, counts and offered acts live in the core too, tested once.
  The look and the interaction belong to the web app.
- **The knowledge queues are scheduled on the device by the core**, so a
  queue keeps serving while the connection is down.
- **The server schedules what depends on the server already: the pick of a
  sitting or a recall, mastery, the stored predictions and any reminder sent
  while the app is closed.** FSRS replay and the question states therefore
  exist in TypeScript and in Python, held together by the shared fixtures.

## The fixtures

- **The Python side generates the fixtures, and both suites check them.** A
  fixture is regenerated from the Python side, never edited by hand, so a rule
  changed in one copy fails the other copy's tests.
- **`just fixtures` generates the cases of the rules Python holds: FSRS replay
  and the question states.** A rule only TypeScript holds, such as gating or a
  queue, keeps the cases generated before the merge until a server feature
  reads that rule.
- **A rule changes in `knowledge/` first, then in both copies.**
  The doc is the contract the fixtures are generated against.

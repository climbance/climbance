# Shared core

The web app imports one TypeScript package, `packages/core`, and keeps a look
of its own.

## Three layers

- **Three layers divide the code.** The rules live in the core, as one copy. A
  screen's labels, counts and offered acts live in the core too, tested once.
  The look and the interaction belong to the web app.
- **The knowledge queues are scheduled on the device by the core**, so a
  queue keeps serving while the connection is down.
- **The server computes the pick and mastery and stores predictions.**
  Python and TypeScript share the scheduling rules for FSRS replay and
  question states.

## The fixtures

`just fixtures` updates the scheduling cases in
`tests/fixtures/knowledge/scheduling.json` from the Python implementation.
The Python and TypeScript suites check the shared cases. The command
preserves the existing cases for rules that live only in TypeScript,
including gating and queues.

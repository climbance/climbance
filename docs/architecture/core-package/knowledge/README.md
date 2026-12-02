# Knowledge rules

The rules a client applies to the knowledge modules: the schedule that spaces
the questions, the gates that open them, the queues that serve them, and what a
client keeps on the device. `packages/core` holds them in TypeScript, and both
clients import that package.

The rules were learn's, a personal study app merged into the engine on
2026-11-10. learn's native app became the engine's client. The server holds
FSRS replay and the question states in Python too. Shared fixtures hold
`packages/core` and the server to these files.

## Foundations release

The server selects Level 0 questions and drills for the learner snapshot.
Web and mobile filter cached snapshots to Level 0 before building a board.
The topic map and queues share that board with placement, review and exams.
Progress counts released questions and uses the existing group pass threshold
for completion. Module progress covers core topics where the module has them.

A released lesson teaches only Level 0 and has a question group in the release.
The release drops dependencies on unreleased groups and lessons. The author
bank retains the full published content, and the study log keeps its history.

| File | Holds |
|---|---|
| [`schedule.md`](schedule.md) | FSRS replay, the ratings, the question states |
| [`gating.md`](gating.md) | Levels, the prerequisite graph, the frontier |
| [`queues.md`](queues.md) | The queues, the daily limit, settings, the focus, module status and order |
| [`certifications.md`](certifications.md) | Certifications and exams |
| [`baseline-tests.md`](baseline-tests.md) | The baseline and the delayed tests |
| [`placement.md`](placement.md) | Checking what a learner already knows in a topic |
| [`store.md`](store.md) | A client's copy of the content and the log, and its outbox |

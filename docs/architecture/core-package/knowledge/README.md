# Knowledge rules

The rules a client applies to the knowledge modules: the schedule that spaces
the questions, the gates that open them, the queues that serve them, and what a
client keeps on the device. `packages/core` holds them in TypeScript, and the
web app imports that package.

The rules were learn's, a personal study app merged into the engine on
2026-11-10. The server holds FSRS replay and the question states in Python
too. Shared fixtures hold `packages/core` and the server to these files.

## Foundations release

The server selects questions through the module's `released_level` in
`graph.toml` for the learner snapshot. The web app applies the same limit to
cached snapshots before building a board. The default release is Level 0,
including for older snapshots.
The topic map and queues share that board with review and exams.
Progress counts released questions and uses the existing group pass threshold
for completion. Module progress covers core topics where the module has them.

A released lesson teaches levels within the release and has a question group
in the release.
The release drops dependencies on unreleased groups and lessons. The author
bank retains the full published content, and the study log keeps its history.

| File | Holds |
|---|---|
| [`schedule.md`](schedule.md) | FSRS replay, the ratings, the question states |
| [`gating.md`](gating.md) | Levels, the prerequisite graph, the frontier |
| [`queues.md`](queues.md) | The queues, the daily limit, settings, module status and order |
| [`exams.md`](exams.md) | Exams |
| [`baseline-tests.md`](baseline-tests.md) | The baseline and the delayed tests |
| [`store.md`](store.md) | A client's copy of the content and the log, and its outbox |

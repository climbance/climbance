# Snapshot

The learner snapshot serves Foundations questions, drills and lessons as one
JSON document through `/api/knowledge/snapshot`. The web app loads it
through `packages/core` and applies the same release to older offline copies.
Authors read the full bank through `/api/author/knowledge/snapshot`.
`../core-package/knowledge/store.md` gives how a client keeps it and
revalidates it.

- **The content reaches a client as one snapshot, at snapshot format 6.** The
  format is the module tree, the questions, the lessons and the scheduling
  rules in one JSON document, and the loader in `packages/core` reads it. A
  field added since format 6 is left out where empty: the drawings
  `../content-repo/modules.md` `## Diagrams` gives, and a topic's `sub_titles`
  and `sub_techniques`, and a module's `summary` and `drills`.
- **The snapshot lists topics in authored order and marks optional topics
  with `optional = true`.** Clients read a missing `optional` field as core,
  including in snapshots cached before the field was added. The field
  replaces `tier`. Clients derive the curriculum order from the needs graph.
- **A module's drill items travel under `drills`, apart from `questions`.**
  An installed app reads every entry of `questions` as a format it knows, so
  a drill there would reach a build that cannot draw it.
  `../content-repo/ai-drills.md` gives the drill items.
- **The snapshot's scheduling rules keep `mastered_stability_days`** for the
  stability at which a question is retained. An installed app reads that key
  from every snapshot, so renaming it would break a build already on a
  phone.
- **The snapshot's ETag is the SHA-256 of its body.** A tag naming the body
  sends a client the snapshot again only when the content in it changed. A
  landing moves the corpus version and leaves the modules unchanged, so it
  leaves the tag unchanged.
- **The `corpus_version` row says when the corpus or the content last
  changed.** The row holds one number. A trigger on each table a served read
  of the corpus or the content folds bumps the number once per statement. A
  trigger sits in the database, so `climb` writing from off the server bumps
  the number as the API does. The migration adding the row lists the tables.
- **A request naming the tag of the current version gets a 304 after one
  indexed read.** Each API process keeps the version it last built the body
  at and that body's tag. A request reads the version first, and builds the
  body only when the version or the tag differs. On 2026-11-30 the body cost
  80 ms on a corpus of prod's size. The 304 cost 1.9 ms in-process, of which
  1.4 ms is any route's floor. A read outside a transaction runs in
  autocommit, so the session's read and the version's send no `BEGIN` and no
  `ROLLBACK`.

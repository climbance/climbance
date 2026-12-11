# Knowledge sync

The web app reads the snapshot and writes sync lines through
`packages/core`. The wire keeps some names the store does not use, and the
engine translates them at its edge, so the store keeps this project's names.

- **The web client sends the owner of its copy with each upload.** A
  session for another user gets HTTP 409 before any study records are read
  or written. The web tab reloads and keeps the old account's outbox.
  Older clients omit this field and sync as the session user.
- **A client syncs sync lines**: `attempt`, `session`, `status`, `focus`
  and `lesson`. Each line carries a `client_id` and names its content by
  slug. Older clients can still sync focus records. Current clients
  ignore them when selecting study material.
- **Three line kinds are the engine's own**: `setting`, `raise` and `order`.
  The settings, the raise and the module order were kept on the device before
  the engine synced them, so format 6 has no line for any of the three.
- **A `setting` line carries the name and the value**, as `name` and `n`.
- **An `order` line names every module by slug, as `courses`.** A line naming
  a module the store does not hold is refused, as any line naming unknown
  content is. Sync still accepts and returns order lines from older clients,
  and export keeps them. Current clients use the shared Knowledge order.
- **Three names change at the edge.** The wire's `card` format is stored as
  an open question, and its `drill` queue as the filtered queue. Its
  `exam-L<n>` session is stored as an `exam` stint at level `n`. A line read
  back carries the wire's names again.
- **A `cert` line and a `session` line of mode `cert-<id>` are refused.**
  Each recorded an exam taken for a certificate on a topic, a feature removed
  on 2026-12-08. An app installed before that date may still hold either line
  in its outbox, and a refused line leaves the outbox.
- **A `session` line of mode `placement` and an `attempt` line of measure
  `placement` are refused.** Each recorded a test placing a user above the
  levels the user already held, a feature removed on 2026-12-08. A
  browser's copy older than that date may still hold either line in its
  outbox.
- **A test's lines carry its topic.** A `session` line whose mode is
  `baseline` or `delayed` names its `course`, its `topic` and its `level`.
  An `attempt` line given in a test carries its `measure`.

## Acknowledgement and readback

- **A line naming content the store does not hold is refused alone.** The
  rest of the upload is stored, and the reply names each refused line.
- **A sync returns the user's records since a cursor**, one append order per
  table. Uploads for the same account take its row lock before allocating
  append positions, so a reader can advance its cursor while another
  device writes. Retrying an accepted line counts it as known. A device
  merges readback by `client_id` regardless of which device wrote it.
- **A sync reads the content's slugs only when a line needs them.** A line
  stored or returned names its module, question or lesson by slug, which the
  store keys by minted id. A sync carrying no line and finding none since its
  cursor reads no content, and that is the common case on a page load. On
  2026-11-30 reading every slug cost 7.4 ms of the empty sync's 10 ms, and
  the empty sync now costs 4–5 ms against `/api/me`'s 2 ms.
- **One query finds which tables hold a record past the cursor.** Only those
  tables are read, so a sync finding nothing sends that query alone. A sync
  carrying no line reads outside a transaction. On 2026-11-30 the probe took
  the empty sync from 4 ms to 2.5 ms in `just budget`, where a query per table
  sent nine.

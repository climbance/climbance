# Seam checks

`climb seams` reads the rows breaking each seam rule in
`../database/seams.md`, and writes nothing. `just prod seams` runs it on the
deployed store, through the tunnel `../concepts/deployment.md` gives.

- **The command prints each rule's id, its count of breaking rows, and the
  first five rows.** `--show` sets how many rows each rule prints. A row names
  the ids a reader needs to find the record, such as an attempt's id.
  `--show 0` keeps counts and summaries only. A negative limit is a usage
  error and exits 2.
- **The command exits 1 when any rule is broken, and 0 when every rule
  holds.** A script running the checks then stops on a broken seam without
  reading the output.
- **Every rule runs in one transaction, set `REPEATABLE READ` and `READ
  ONLY`.** Postgres refuses any write inside it, so the command is safe on
  the deployed store. Every rule reads the same snapshot, so two rules never
  disagree about a row written mid-run.
- **Most rules are one SQL query each.** Two rules call the engine's own
  code instead, so each rule cannot drift from the reader it checks.
  `claim-outside-vocabulary` reads the vocabulary's codes. `account-unpruned`
  reads the idle accounts `climb log prune` deletes.
- **A rule's time thresholds are measured from the run's start.** Rows awaiting
  a hand-off use a seven-day grace period where the rule specifies it. The
  inactive-account rule allows one day after the 365-day pruning cutoff.
- **A test builds a store keeping every hand-off, and the store reads
  clean.** The test then adds one breaking row per rule, and the rule reports
  that row. A rule with no breaking row in the test fails the test, so each
  new rule needs one.

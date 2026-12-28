# Log records

The rules every record of a user's private log follows. The log holds the
user's attempts, the techniques each used, why each went the way it did, the
study a card run tracks, and the knowledge log. The sitting and timer stores
update their records as practice runs. Attempts and their verdicts are
append-only.

## Every record keyed to an attempt

Claims and self-labels carry an engine-minted `id`, the `attempt_id` they
refer to and `created_at`. The shared reader selects the latest record per
key, with append order breaking a tie. [Claims](../api/attempt-claims.md)
apply that rule per writer before resolving precedence.

## One user's log

- **The practice log follows the user across sittings, timers, attempts,
  test runs, card runs and recalls.** It includes predictions, verification
  results, claims and self-labels, feedback, runner faults and retirement
  requests. Assisted sittings also contribute turns, suggestions, suggestion
  events, and the sitting and timestamp of each reserved code run. The log
  includes calls made about the user's code or for their request.
- **The knowledge log is part of it**: the user's answers, stints, module status
  changes, focuses, lesson marks, setting changes, limit raises and module
  orders, as `../api/knowledge-log.md` gives them. An erasure removes them
  with the rest, and the user's sessions stay as the sign-in does.
- **A reader given a user reads that user's records in its query.** No command
  loads every user's log to filter it, so the author's log, which every eval
  reads, never mixes with another user's.
- **`climb log export --user <id>` prints one user's activity as JSON.**
  Without `--user` it selects `CLIMB_DEV_LOGIN`, falling back to `local`.
  The CLI and the Settings download read the same database snapshot per
  export. Sign-in identities and session tokens stay outside the log.
- **Admission state stays out of exports.** Erasure clears
  `run_admissions` and `assistant_requests`. The activity log keeps
  assisted custom run counts separately from these temporary controls.

- **The lab is part of it**: the lab as it is now, each revision of the user's
  system and each request, as `../api/lab-requests.md` gives them, and each
  check, as `../api/lab-checks.md` does.

## Erasure

- **`climb log erase` deletes one user's whole log in one transaction.**
  The log belongs to its user, so a user leaving takes the log along. The
  user and its sign-in stay, and a new log starts at the next sitting.
- **A call is erased with the log only where no other record names it.** A
  problem's cases name the call that wrote them, and that call is product
  data.
- **The append-only tables let a delete through only while an erasure runs.**
  The erasing transaction sets a setting of its own, and the trigger refusing
  a delete reads that setting. An update is refused either way, so an erasure
  removes a log and revises no record.
- **The erasure asks for the user id typed back, and `--user` has no
  default.** An erasure cannot be undone, and a default would name the
  author's own log.
- **A user exports the record and deletes the account from the settings.**
  `climb log export`, `climb log erase` and `climb log delete` serve the
  operator. An erasure keeps the account, and `climb log delete` deletes it
  as the account menu does. A user acting without the operator needs both
  acts in the app.

# Attempt log

An attempt is a user's solution to a problem, successful or failed, with its
attempt verification. The engine commits the attempt, its verification and
any timer stop together. A failed write leaves the submission out of history.
Each accepted resubmission is a new attempt, even for identical code.

- **The drill loop is the only source.** The engine served the problem and
  watched the sitting, so nothing else is in a position to assert an attempt.
- **An attempt records whether its sitting restored an earlier solve**, as
  `restored`. The page sends it with the submission, and the engine does not
  check it, for the reason `../README.md` gives about guarding a verdict. Absent
  on every attempt written before the field, and absent means no restore.
- **Mastery requires an unaided solve.** A restored attempt keeps its
  verdict but cannot establish an independent solve for the sitting.
- **The verification is its own record**, an `AttemptVerification` keyed by
  `attempt_id`, as a canonical's verification is keyed by `solution_id`.
  `solved` is the projection over the verification's results, and the raw
  result carries what the projection drops. A timeout and a wrong answer are
  both unsolved, and only the timeout is evidence of slowness.
- **An attempt's verification is a record type apart from a solution's**, as
  an attempt claim is apart from a solution claim. The results of the user's
  own code are private, and a solution's verification is product data. One
  type in both stores would leave privacy to whichever writer chose the file.
- **The two types share the fields a run is decided by**: the cap, the runner
  and the per-case results. `runner.md` fixes what each of those means.
- **`time_to_solve_sec` is cumulative.** Each timed submission carries
  elapsed time through its finish, excluding pauses. A regular timed
  attempt carries `timer_id` and the timer's `started_at`. A stored sitting
  supplies `sitting_id` and its own start, with elapsed time measured from
  `clock_started_at`. Without a clock the duration is absent.
- **Problem techniques are never denormalized onto an attempt.** Problem
  techniques are re-derivable and the log is not, so a copy taken when the
  attempt was written would drift with no way to tell which is right.

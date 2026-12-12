# Submission

Takes a user's code for a problem, refuses it past the run caps, and mints the
attempt carrying the result. It also runs the code on cases the user chose
without minting an attempt. `../flows/drill-loop.md` gives the steps of the
drill loop around it.

## The test run

- **A test run checks a draft against up to eight cases the learner chose.**
  Its result creates no attempt and earns no score. Its timing still
  matters when [grouping submissions](sitting.md#the-derived-sitting).
  Testing between submissions can keep an untimed sitting open.
- **The Cases tab starts on the samples, and the learner edits, removes
  and adds cases.** A reset returns to the samples. A learner tests the edge
  case the samples leave out, as on the contest platforms.
- **The first three stored cases supply the samples.** A small problem can
  expose all its cases as samples. Submit always judges the stored set.
- **A case whose arguments equal a sample's is that sample.** The run
  compares the code's value with the sample's stored expected value, under
  the sample's tolerance.
- **An own case takes its expected value from the problem's reference
  solution, run on the same arguments.** An own case is a case the user
  typed or edited. The reference runs in a container of its own before the
  code, and decides by the first sample's tolerance. An expected value shown
  for any input reveals the answer to that input. The engine accepts this,
  since it does not guard a verdict against the solver.
- **An own case the reference gave no value for is left undecided.** The
  page shows what the code returned, and says the arguments may not fit
  the statement. The reference's error is stored and never served, since
  its traceback quotes the reference's lines.
- **Each case is returned whole: its arguments, the expected value, the
  value returned and the error.** A passed case's value confirms the code's
  output format.
- **A `TestRun` keeps the code, arguments and results** in the learner's
  private, append-only log. This preserves which edge cases the learner
  tried before submitting. A timed run carries the timer's id. A run on a
  stored sitting requires an active sitting and carries its id.
- **A case's arguments weigh at most 16 KiB as JSON.** A typed input is a
  check of an edge case. A stress input belongs to the cases a submission
  runs.

## Reading submissions back

- **`GET /api/problems/{problem_id}/submissions` lists the user's attempts
  on the problem, newest first, across every sitting.** Each row carries the
  verdict, the cases passed, the first failing case's outcome, the time to
  solve, and whether the user claimed it. The rows are read from the
  attempts and their attempt verifications, so the list adds no record.
- **`GET /api/attempts/{attempt_id}` reads one attempt whole:** its code, its
  attempt verification and its first failing case with the value it
  returned. Another user's attempt reads as missing.

## The run caps

- **Each user can start 10 runs a minute and 60 an hour in each of three
  groups.** Submissions share a group with assisted custom runs. Sample
  and edited-case tests share another. Graded recalls and recall practice
  share the third.
- **Admission counts a run before judging starts.** The API locks the
  user's row, checks the start times for that group, and stores the new
  start in the same transaction. It releases the connection before waiting
  on the runner. A concurrent request sees the run already in progress.
  Each admission replaces the group's start times in `run_admissions`,
  dropping starts older than one hour.
- **A test run spends one admission.** An edited case can require a
  separate reference run. The one admission covers both executions.
- **The hour's cap is needed beside the minute's.** A run of ten cases that all
  time out holds the broker about 20 seconds, so 10 runs a minute already keep
  the broker busy, and the minute's cap alone admits 600 an hour.
- **A runner failure keeps the admission.** Submissions, test runs and
  recalls record a [run fault](run-faults.md). An assisted custom run
  returns 503 and keeps its [run count](sitting.md#the-live-assistant)
  without writing a `RunFault` or an attempt.
- **A run's code is refused past 65,536 characters, before any container
  starts.** A solution is a few kilobytes, and the code reaches the broker and
  the container whole.

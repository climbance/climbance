# Submission

Takes a user's code for a problem, refuses it past the run caps, and mints the
attempt carrying the result. It also runs the code on cases the user chose
without minting an attempt. `../flows/drill-loop.md` gives the steps of the
drill loop around it.

## The test run

- **A test run executes a sitting's code on at most eight cases the user
  chose.** It mints no attempt, so the verdict, mastery and the rating read
  nothing from it. A learner checks a draft without the check counting as a
  failed attempt.
- **The Testcase tab starts on the samples, and the learner edits, removes
  and adds cases.** A reset returns to the samples. A learner tests the edge
  case the samples leave out, as on the contest platforms.
- **A test run never covers the whole set.** A run of every case would let
  a learner repeat it until all pass. The first submission would then always
  pass, and its verdict would measure nothing.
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
- **Each test run is stored, with its code and each case's arguments and
  result.** A `TestRun` record holds one, private to the user and
  append-only. Mastery reads no test run yet. The records are kept so a
  later rule can read how a solver worked, such as which edge cases the
  solver tried before the first submission. A run never stored cannot be
  read later. A run weighs a few kilobytes. Pruning old runs waits until
  the table's size shows a need.
- **A test run passes the submission's checks.** The first test run mints
  the sitting where none runs, as a first submission does. An ended or cold
  sitting takes no test run. A cold sitting measures the rating, and its
  first submission has to be made without a check.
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
- **A running cold sitting's attempts are absent from both reads until the
  sitting ends.** A cold sitting shows a failing case by its number alone
  while it runs, as `rating.md` gives. The two reads would otherwise show the
  case's arguments and its expected value.

## The run caps

- **A user's submissions are capped at 10 a minute and 60 an hour, and a user's
  recalls are capped by the same bounds.** Each runs untrusted code on the
  server, and the broker admits one run at a time, so one user's burst is every
  other user's wait. Each cap is counted over the user's own records of its
  window, and a run past it is refused before any container starts.
- **A user's test runs are capped by the same bounds, counted apart from
  the submissions.** A test run runs a few small cases where a submission
  runs the whole set. One counter over both would spend the submissions on
  checks. A test run the sandbox answered nothing for counts against the
  test run caps. A test run with an own case starts a second container for
  the reference, and both containers run at most eight small cases.
- **A user's submissions and recalls are counted apart, each against the
  bounds.** A recall runs a template's few cases where a submission runs a
  problem's whole set, and one counter over both would refuse the cheaper run
  for the more expensive one's burst.
- **The hour's cap is needed beside the minute's.** A run of ten cases that all
  time out holds the broker about 20 seconds, so 10 runs a minute already keep
  the broker busy, and the minute's cap alone admits 600 an hour.
- **A run the sandbox answers no result for is stored as a run fault, and the
  caps count it.** A solution can end its own container, and the run held the
  broker as long as a judged one. `run-faults.md` gives the record.
- **A cold submission counts against the same caps.** The cold route submits
  through the drill loop's `submit`, and its attempts are the user's attempts.
  A separate count would let a cold sitting run code past the bounds.
- **A cap on the sandbox time a user takes in an hour is deferred until real
  use shows one user filling the broker's queue under the counted caps.** It
  would sum the case times each run already stores, a timed-out case counted at
  the cap, so it limits the resource the users share rather than a count.
- **A run's code is refused past 65,536 characters, before any container
  starts.** A solution is a few kilobytes, and the code reaches the broker and
  the container whole.
- **A custom run in an assisted sitting counts against the submission caps.**
  The engine records admission before asking the runner, including when the
  runner fails. A custom run returns its outcome without minting an attempt.

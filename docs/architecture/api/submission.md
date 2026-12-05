# Submission

Takes a user's code for a problem, refuses it past the run caps, and mints the
attempt carrying the result. It also runs the code on the problem's samples
without minting an attempt. `../flows/drill-loop.md` gives the steps of the
drill loop around it.

## The sample run

- **A sample run executes a sitting's code on the problem's samples: its
  first three cases, in the order they were appended.** It mints no attempt,
  so the verdict, mastery and the rating read nothing from it. A learner
  checks a first draft without the check counting as a failed attempt.
- **A sample run covers three cases, never the whole set.** A run of every
  case would let a learner repeat it until all pass. The first submission
  would then always pass, and its verdict would measure nothing.
- **Each sample is returned whole: its arguments, the expected value, the
  value returned and the error.** A submission shows the first failing case
  alone. Three samples are small enough to show every one, and a passed
  sample's value confirms the code's output format.
- **Each sample run is stored, with its code and each sample's result.** A
  `SampleRun` record holds one, private to the user and append-only. Mastery
  reads no sample run yet. The records are kept so a later rule can read
  how a solver worked, such as the runs before the first submission. A run
  never stored cannot be read later.
- **A sample run passes the submission's checks.** The first sample run
  mints the sitting where none runs, as a first submission does. An ended
  or cold sitting takes no sample run. A cold sitting measures the rating,
  and its first submission has to be made without a check.

## The run caps

- **A user's submissions are capped at 10 a minute and 60 an hour, and a user's
  recalls are capped by the same bounds.** Each runs untrusted code on the
  server, and the broker admits one run at a time, so one user's burst is every
  other user's wait. Each cap is counted over the user's own records of its
  window, and a run past it is refused before any container starts.
- **A sample run counts against the submission caps, and so does a sample
  run the sandbox answered nothing for.** A sample run starts a container
  as a submission does.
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

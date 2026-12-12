# Sitting

A sitting is one stretch of work on one problem. A regular sitting is derived
from the user's submissions and test runs on the problem. A timer times a
regular sitting where the user asks for timing. An assisted sitting keeps a
stored record of its own.

## The derived sitting

- **A regular sitting is derived from the log on every read and never
  stored.** One function groups a user's submissions and test runs on one
  problem into sittings, and every reader calls it: mastery, the template
  schedule, the card states and the ladder. A rule changed later regroups the
  whole history alike, with no migration.
- **A gap of more than 45 minutes between two acts on the problem starts a
  new sitting.** An act is a submission or a test run. A test run is work on
  the problem, so a learner checking cases for an hour between two
  submissions stays in one sitting. Two of the first seven stored sittings
  were left running for hours, and 45 minutes was the idle bound those
  sittings were ended at.
- **A timer's acts are one sitting, whatever the gaps between them.** Starting
  a timer starts a new sitting, and an untimed act after the timer starts the
  next one.
- **A solve does not end an untimed sitting.** A further submission, such as
  the better form after a brute force, joins the sitting. A solve stops a
  running timer, so a timed sitting ends at its solve. Mastery and the template
  schedule read a sitting's verdict through its first unaided solve, as
  `../flows/drill-loop.md` gives.
- **An act carrying a stored sitting's id belongs to that sitting.** An
  assisted sitting and every sitting minted before the derived rule keep the
  boundaries their record stored. Grouping those acts again by
  the gap would move readings the user has already seen.
- **The grouping is a rule about the log, not a guess stored with it.** The
  rejected alternative was a stored record ended by an idle bound. That bound
  is the same guess about a pause, made once and frozen, and it needed a
  heartbeat from the page to keep a thinking user's sitting open.
- **A sitting is over once its last act is more than 45 minutes old**, or once
  its timer stopped. The ladder reads a rung's sitting that is over with no
  submission as a skip, as `../flows/solving-a-rung.md` gives.

## The timer

- **A timer is the stored record of timed practice on one problem.** It holds
  the problem, the start, the pauses, the stop and the device it started on.
  Untimed practice is legitimate and leaves no record but its acts.
- **The user starts the timer with Start timer**, and pauses, resumes and
  stops it. A timer runs until the user stops it or a submission solves the
  problem. The solve stops the timer at the submission, so its elapsed time
  equals the attempt's time to solve. A pause or resume while the submission
  is being judged does not change that time. An explicit stop during judging
  stands. Two tabs starting the same timer receive the same id.
- **A timer has no idle bound.** The timer is the user's, and returning to the
  problem shows its time and Stop. A forgotten timer gives a long time to
  solve on the attempt. Mastery scores the verdict independently of elapsed
  time.
- **A pause is stored as its own interval**, `at` and `until`. A total of the
  time paused says how long and never how often. Only the last pause is open,
  and a timer stops with none open.
- **The elapsed time runs from the start and excludes every pause.** A
  submission while the timer runs carries the timer's id and the elapsed time
  as `time_to_solve_sec`. An untimed submission carries neither, and a time
  reconstructed afterwards would be a guess.
- **A test run while the timer runs carries the timer's id**, so the grouping
  reads it in the timer's sitting.
- **The timer is revised in place, as the draft store is.** Its state moves
  while it runs. No append-only record carries the pause history, and that
  cost is accepted: the attempt carries the time the board reads.
- **A regular sitting has no separate address or end button.** The
  [problem page](../web-app/pages/problems/problem/README.md) shows the
  timer and keeps past work in Submissions.

## The stored sitting

- **A stored sitting idle longer than 45 minutes is ended at its
  `last_active_at`.** The ending happens on the next read or action, so the
  end is the same whenever a request reaches it.
- **A stored sitting records the device it was minted on**, as `device`, and
  when it was last touched, as `last_active_at`. Each submission and each
  read of a running stored sitting sets `last_active_at`. An admitted
  assistant message, suggestion insertion or custom run also refreshes it.
- **Ending a stored sitting does not touch `last_active_at`.** A sitting
  the user ended carries an `ended_at` later than its last activity, and one
  the bound ended carries the two equal.
- **The stored sittings of regular practice minted before the derived rule
  are kept.** Their attempts carry their ids, and readers group those attempts
  by them. Regular practice writes no new stored sitting.

## The live assistant

- **Starting an assisted sitting sets `assistance` when the engine mints it.**
  The assisted sitting is a stored sitting and keeps the stored rules above.
  Its submissions and its test runs are sent to its own routes, so each
  carries its id.
  The assistance is fixed so every submission can carry it for mastery.
- **The authenticated assistant route sends the statement, signature, editor
  files and previous exchanges through the call log.** Each successful reply
  can be read again by the sitting's owner. The account export includes the
  turns and the calls, and erasure removes both.
- **The engine admits one assistant call per user at a time.** The
  [reservation](README.md#routes-that-wait) in `assistant_requests`
  spans the model call.
  The [daily cap](README.md#model-calls) applies across sittings.
- **Each sitting has a budget of 40,000 input and output tokens combined.**
  Before sending, the engine adds the prompt's UTF-8 byte length, chat
  framing reserve and 2,000-token reply cap to usage so far. Missing
  usage counts the corresponding reserve. Refusal leaves the sitting open.
- **A custom run takes a JSON array of arguments and returns the outcome of
  running `solve` once.** The engine saves a count before calling the runner
  so the run shares the submission caps. The problem's stored cases judge
  submissions through the ordinary route.
- **An insert records the suggestion and its editor file.** Each admitted
  custom run records an event for each suggestion previously inserted in that
  sitting. Account export and erasure include these private records.
- **The result derives fate from the first insert and the next submission.**
  The inserted code must still occur as a contiguous block of lines in its
  file to count as unchanged. Changed code takes precedence over a run.
  Without a submission, the recorded insert and runs decide the fate.

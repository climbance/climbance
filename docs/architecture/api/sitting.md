# Sitting

A sitting is one stretch of work on one problem. A regular sitting is derived
from the user's submissions and test runs on the problem. A timer times a
regular sitting where the user asks for timing. A cold sitting and an assisted
sitting keep a stored record of their own.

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
  schedule read a sitting's verdict through its first solve, as
  `../flows/drill-loop.md` gives.
- **An act carrying a stored sitting's id belongs to that sitting.** A cold
  sitting, an assisted sitting, and every sitting minted before the derived
  rule keep the boundaries their record stored. Grouping those acts again by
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
  equals the attempt's time to solve. A clock left running after the solve
  disagreed with `Solved in <time>`. Starting a timer on a
  problem whose timer runs reaches the running one, so a second tab shows the
  same clock.
- **A timer has no idle bound.** The timer is the user's, and returning to the
  problem shows its time and Stop. A forgotten timer gives a long time to
  solve, which mastery reads as slow. That cost is accepted against a page
  heartbeat and an automatic end the user did not ask for.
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
- **The page shows the timer, not the sitting.** A sitting has no address, no
  end press and no ended state on screen. The Submissions tab reads past work
  back, as `../web-app/pages/problems/problem/README.md` gives.

## The stored sitting

- **A cold sitting is stored, minted as its statement is served.** Its clock
  starts then. The rating reads its limit and its end.
  `rating.md` gives its rules.
- **A stored sitting idle longer than 45 minutes is ended at its
  `last_active_at`.** The ending happens on the next read or action, so the
  end is the same whenever a request reaches it. A cold sitting also ends at
  its limit.
- **A stored sitting records the device it was minted on**, as `device`, and
  when it was last touched, as `last_active_at`. Each submission and each
  read of a running stored sitting sets `last_active_at`.
- **Pressing a cold sitting's End does not touch `last_active_at`.** A sitting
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
- **The engine admits one assistant call per user at a time.** The token
  check adds the prompt's UTF-8 byte length, a reserve for chat framing and
  the reply cap to the sitting's accumulated usage. A call with missing usage
  counts the corresponding reserve.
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

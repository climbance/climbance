# Problems

The API reads a landed problem from the corpus and serves it: its statement,
its templates and its test cases. Generation writes the problem record, and
`../cli/generation/problem.md` gives it. This file gives what serving a problem
and retiring one hold to.

- **A created problem is served.** `created` means written and verified, and
  no later gate stands between that and serving. Retirement is the only status
  move.
- **A problem is never edited, and only its status moves.** A statement that
  says the wrong thing is retired `defective` and a new problem is written.
  The retired problem's attempts stay with the record they were made against,
  and no case moves under them. A generated statement passes every gate or is
  retired, so a write path for wording would buy nothing and could change what
  a verdict means.
- **A problem is retired by hand, in the terminal.** A problem is served to
  every user, so one user's reading of a statement may not remove the problem
  from another user's practice. A user asks for a retirement with a retirement
  request, which the author reads first. `retirement-requests.md` gives the
  record.
- **Retirement names its reason.** `defective` is a statement that asked for
  something its cases do not decide. `copied` is a problem the screen site
  named a published source for, and its attempts stay in mastery: the solver
  solved what the problem asked.
- **A defective problem's attempts are excluded from mastery, both
  directions, at read time.** The failure was the problem's fault, and
  excluding only the failures would raise a solve rate because a problem was
  broken. The attempts stay readable, and the board stops counting them.

## The listing

- **`/api/problems` answers one page of twenty rows, each filter's chip counts
  and the page count.** The request names the techniques, the difficulties and
  the page. On 2026-11-30 the whole listing of 1,033 problems was 227 KB and
  cost about 30 ms of CPU, and both clients showed twenty rows of it.
- **The rows and the counts are read in SQL over the corpus views.**
  `served_problems` gives each problem's label, and `served_problem_codes` its
  codes. A problem carries each code above its own as well, from pairs the
  vocabulary passes in the query, as `lineage` gives on a row.
  `src/climb/problems/listing.py` holds the queries.
- **The page keeps the order `every` gives.** A problem never attempted sorts
  by id, ahead of every attempted one. So the query cuts the page from the
  problems never attempted, by id, and the attempted ones passing the filters
  are read by id and sorted after them.
- **Each chip counts what pressing it would leave.** A difficulty's count holds
  the technique filter, and a technique's count holds the difficulty filter.
  The techniques keep the order of their counts over every served problem, so
  no chip moves as a count does.
- The listing's `progress` counts all served problems and how many distinct
  problems the signed-in user has attempted and solved unaided. These totals
  include every difficulty and technique on every page.

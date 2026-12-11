# Problems

The API reads a landed problem from the corpus and serves it: its statement,
its templates and its test cases. Generation writes the problem record, and
`../cli/generation/problem.md` gives it. This file gives what serving a problem
and retiring one hold to.

- **A created problem is served.** `created` means written and verified, and
  no later gate stands between that and serving. Retirement is the only status
  move.
- **A stored slug survives title edits and retirement.** Postgres assigns it
  from the title when the problem lands and adds a numeric suffix when the
  slug is already taken. A title edit changes the display title alone.
  `GET /api/problems/{problem_id}` accepts an ID or slug and returns both.
  It looks up IDs first. The statement, drafts and submissions use the ID.
- **A problem's statement and cases stay fixed.** A statement that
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

- **`/api/problems` answers one page of twenty-five rows, each filter's chip
  counts and the page count.** The request names the techniques, the
  difficulties, the statuses, the title search `q` and the page. On 2026-11-30
  the whole listing of 1,033 problems was 227 KB and cost about 30 ms of CPU.
- **The rows and the counts are read in SQL over the corpus views.**
  `served_problems` gives each problem's label, `served_problem_codes` its
  codes and the problems table its title. A problem carries each code above
  its own as well, from pairs the vocabulary passes in the query, as `lineage`
  gives on a row. `src/climb/problems/listing.py` holds the queries.
- **The user's status on each problem is passed into the query.** The API
  reads the user's attempts and passes each attempted problem's status and
  latest attempt as arrays. An unaided solve makes a problem solved, as the
  row's solved count reads it, and any other attempt makes it attempted.
- **The page orders attempted problems first, then those not started, then
  solved ones.** Attempted and solved problems each read the latest attempt
  first. Problems not started read by id under the "C" collation, so the order
  is stable across pages.
- **Each chip counts what pressing it would leave.** Each filter's counts hold
  every other filter and the search. A technique chip carries the technique's
  display name as `label`. The techniques keep the order of their counts over
  every served problem, so no chip moves as a count does.
- **Each chip also carries `total`, its count under no filter.** The page
  sizes a chip's count to the digits of `total`, so a narrowed count leaves
  every chip in place.
- **`/api/random-problem` names one problem of the filtered set, picked in
  SQL.** It takes the listing's filters without the page. With no status
  filter it leaves solved problems out. The listing's `pickable` counts the
  problems the pick draws from, and the page hides its button at zero.

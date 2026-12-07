# Server load budget

How much server work one board load may cost, and how it is measured.

- **One API process in prod serves 30 board loads a second.** On 2026-11-30
  one board load cost about 4 s of the one Python thread, so two users opening
  the board at once waited on each other. A second process waits until real
  use shows contention. On 2026-11-30 a fresh load met the 10 ms budget by
  best runs, at 9.2 ms. Prod's server has 2 cores, shared with Postgres, the
  broker and the model server, so a second process would not double the rate.
- **The budget is 33 ms of server work per board load in prod.** A board load
  is every request the board page sends: `/api/me`, `/api/board`,
  the snapshot answering 304, and one sync with an empty outbox. Until
  2026-12-07 a load also read `/api/rating` and `/api/projection`, two routes
  since removed, and each run below counts them.
- **Prod's server does the same work 3.2 times slower than the author's
  machine, so the budget is 10 ms there.** On 2026-11-30 each of the board's
  requests was sent one at a time, in prod and locally, over corpora of nearly
  equal size: 1,084 and 1,088 problems. Prod took 4.0 s and the author's
  machine 1.24 s, after removing the 65 ms network round trip from each prod
  request.
- **`tools/load_board.py` measures the budget against one running API
  process.** Each simulated user is a fresh user sending a board load's
  requests one after another. The tool prints each request's cost alone and
  the board loads a second all users complete together.
- **The first run, on 2026-11-30, measured 1,268 ms per board load and 1.07
  board loads a second.** It ran 8 users for 30 s on the author's machine.
  `/api/projection` took 30% of the load, `/api/cards` 20%, `/api/pick` 19%,
  `/api/board` and the snapshot 13% each, and the rest 4%.
- **The second run, on 2026-11-30, after the reads were bounded by the
  corpus views, measured 42 ms per board load and 35 loads a second.** With 4
  to 32 users the rate stayed at 34 to 40 a second, so one process is bound by
  CPU, about 44 ms of it per load. A user with 23 attempts and 3 started cards
  took 137 ms and 18 loads a second, `/api/pick` and `/api/cards` 58% of it.
- **After the second run, a fresh user's load cost about 27 ms of CPU in a
  uvicorn process.** `/api/rating` took 6.3 ms, `/api/cards` 5.7, `/api/pick`
  5.5, `/api/board` 2.7, the sync 2.5, `/api/projection` 2, `/api/me` 1.3 and
  the snapshot 1. A request answered 404 took 0.4 ms, so the eight requests of
  that load left room for 10 ms.
- **The third run, on 2026-11-30, after the cuts, measured 12.8 ms of CPU per
  fresh load, still over the 10 ms budget.** The board load is now six
  requests. `/api/board` took 5.9 ms, `/api/projection` 2.2, the sync 1.7,
  `/api/me` 1.25, `/api/rating` 1 and the snapshot 0.85. One process served 65
  to 70 loads a second with 4 to 8 users. At prod's factor of 3.2 that is about
  24 loads a second against the budget's 30.
- **On this machine a request that waits on Postgres often resumes on an
  efficiency core.** The author's machine is an Apple Silicon Mac with
  performance and efficiency cores. On 2026-11-30 one log's `/api/board` cost
  8.8 to 37 ms of its own thread's CPU, median 27, request after request.
  Forced onto the efficiency cores, a fresh user's board cost 12.6 to 23 ms
  against 3.4 to 4.8. The log's board waits on Postgres 28 times against a
  fresh board's 17. Prod's server has no efficiency cores, so a load's cost is
  read from its best of 100 requests, on a performance core, and a mean
  overstates a log's cost.
- **After the cuts for a log, a fresh load cost 9.2 ms by best runs, and a load
  for a log of 23 attempts, 34 sittings and 3 started cards 18.2 to 20.1 ms.**
  That is 1.99 to 2.18 times a fresh load, measured through httpx's ASGI
  transport on 2026-11-30. Before the cuts the log's load cost 20.5 to 21.7 ms
  by best runs, and 32.4 ms by uvicorn's mean. The cuts were three. A ladder's
  cut leaves out the problems a sitting skipped and reads them by id, so the
  log's three ladders read 78 rows, from 228. A retired problem's head is read
  from `retired_problems` in the same query. The projection recomputes only the
  need sets a perturbed technique binds. The projection and the rating still
  read the log `/api/board` just read, which the board could gather once.
- **`tests/test_load_budget.py` fails when one board load costs more than 10 ms
  in-process.** It builds a synthetic corpus and content of prod's size in the
  test database, so its reading does not depend on any developer's copy. It
  sends each request through httpx's ASGI transport: `TestClient` spent 2.1 ms
  of CPU on a request answered 404, the transport 0.5. It read 1,102 ms at
  first and 17 to 18 ms on 2026-11-30, once `/api/rating` read only cold
  sittings' ratings (4.3 to 1.7 ms) and an empty sync sent one query (4 to 2.5
  ms).
- **The budget test runs alone, through `just budget` and a CI job of its
  own.** Beside the suite's other workers it would time their load rather than
  the board's. The CI runner's speed against the author's machine is not
  measured yet. It is read from the job's first passing run, before the
  budget gates a commit.

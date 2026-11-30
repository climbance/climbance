# API

Python and FastAPI. It answers JSON under `/api`, serves the web app's files,
signs users in and records the log. A file beside this one gives each
component.

## One origin

The web app is served from one origin. The API answers JSON under `/api`, and
the frontend is built to static files. Locally, Vite serves the files and
proxies `/api` to the API. Deployed, the API serves the built files beside
`/api`, and Caddy in front of the API holds the certificate.

- **A second origin is rejected.** Every request would need CORS, and the
  session cookie would have to cross domains.
- **A path naming no file is answered with `index.html`.** The frontend routes
  its pages by URL, so a reload of any page reaches the app rather than a 404.
  A path under `/api` naming no route stays a 404.

## Writes

- **A write is refused unless it is sent as JSON, and the pages send every
  request as JSON.** A form on another site cannot send JSON, and JSON from
  another origin needs a preflight the API never answers. So the session cookie
  carries no write another site forged.

## Client error reports

- **Each client reports an error it did not handle, and the API writes the
  report as one line of its log.** The report names the user, the client, the
  build, the page and the error's message and stack, and no code the user
  typed. A table is rejected, since the log already keeps 14 days and the
  privacy policy already states them.
- **A client sends each distinct error once per load, and the API refuses a
  user's reports past 10 a minute.** A render failing in a loop would otherwise
  fill the log. The API counts the reports in memory, per worker, since a
  report is no stored record.

## Model calls

- **The model calls a user's requests make are capped at 50 a day.** The
  model budget is shared by every account, and one account calling without a
  cap could spend the budget of all the others. No route makes a model call
  yet, and the framing judge of the recognition drill will be the first.
- **The call itself checks the cap, before the request is sent.** A call that
  names a `user_id` past the cap is refused unsent and leaves no call record.
  A call site therefore cannot omit the check.
- **The cap is counted from the call log, over the user's own calls of the
  last 24 hours.** Each call a request makes carries the account in
  `user_id`, as `../cli/calls.md` gives. A call `climb` makes names no
  account, so the author's generation and evals never count against a user.
- **A call past the cap is refused with a 429 and the message "50 model calls
  a day is the cap".** The run caps in `submission.md` answer the same way,
  and each client shows the message as it shows a run cap's.

## Server load budget

- **One API process in prod serves 30 board loads a second.** So dozens of
  users fit on the server before a second worker is added. On 2026-11-30 one
  board load cost about 4 s of the one Python thread, so two users opening the
  board at once waited on each other.
- **The budget is 33 ms of server work per board load in prod.** A board load
  is every request the board page sends: `/api/me`, `/api/board`,
  `/api/rating`, `/api/projection`, the snapshot answering 304, and one sync
  with an empty outbox.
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
- **A fresh user's load costs about 27 ms of CPU in a uvicorn process.**
  `/api/rating` took 6.3 ms, `/api/cards` 5.7, `/api/pick` 5.5, `/api/board`
  2.7, the sync 2.5, `/api/projection` 2, `/api/me` 1.3 and the snapshot 1. A
  request answered 404 took 0.4 ms, so the eight requests leave room for 10 ms.
- **`tests/test_load_budget.py` fails when one board load costs more than 10 ms
  in-process.** It builds a synthetic corpus and content of prod's size in the
  test database, so its reading does not depend on any developer's copy. It
  sends each request through httpx's ASGI transport: `TestClient` spent 2.1 ms
  of CPU on a request answered 404, the transport 0.5. It read 1,102 ms at
  first and 17 ms on 2026-11-30, once `/api/rating` read only cold sittings'
  ratings (4.3 to 1.7 ms) and an empty sync sent one query (4 to 2.5 ms).
- **The budget test runs alone, through `just budget` and a CI job of its
  own.** Beside the suite's other workers it would time their load rather than
  the board's. The CI runner's speed against the author's machine is not
  measured yet. It is read from the job's first passing run, before the
  budget gates a commit.

## Corpus reads

A request on the board page reads rows bounded by what the page shows and by
the user's own log. It never reads the whole corpus. On 2026-11-30 a read of
the cards list folded 1,088 problems, 1,253 claims and 1,656 match verdicts to
show 29 cards. That cost grows with every problem generation lands.

- **Three corpus views in Postgres hold the folds every user's ladders
  share.** `served_problems` holds one row per served problem: its id, its
  target template or technique, its standing score and deviation, the
  generator's difficulty, and the codes its canonicals' standing claims
  name, without their parents. `template_problems` holds one row per
  template and served problem whose canonical a standing verdict matches,
  with the time a writer first matched it. `served_problem_codes` holds one
  row per served problem and code, with the problem's score and difficulty,
  and is built from `served_problems`. Each fold depends on the corpus
  alone, so one build serves every user until the corpus changes.
- **Each view is a materialized view, rebuilt from the log and never written
  directly.** Aggregates stay derived views, as `../concepts/invariants.md`
  requires, and dropping a view loses nothing.
- **A view is refreshed when `corpus_version` moved since its build.** A
  trigger on each table of the corpus and the content bumps the version, as
  `snapshot.md` gives. `corpus_view_builds` holds the version each view
  was last refreshed at. A request reading a view compares the two versions
  first, and refreshes the view concurrently under an advisory lock when
  they differ. `src/climb/problems/views.py` does both. A refresh per
  written row would cost a generation sweep one rebuild per landed problem,
  and `climb` writes from off the server.
- **The vocabulary and the bands stay in code.** A card's query passes its
  technique and every narrower code as one array. A difficulty filter
  computes each problem's label from `BANDS` in the query's text. A copy of
  either in a table would be a second source of truth.
- **A card's fill reads each code's problems by index.**
  `served_problem_codes` is indexed by code and id, so a query reads each
  code's first problems in id order and stops at the card's cut. On
  2026-11-30 this took the fill's query from 6.8 ms to 2.2 ms, where
  unnesting every served problem's codes per request had cost most of it.
  Each ladder query sorts ids in the `"C"` collation, the order Python's
  `sorted` gives and `ladder.py` relies on. The database's locale collation
  orders some ids differently, and its sort cost the covering query half of
  its 4.4 ms.
- **A card's fill is cut in SQL, and ordered in `ladder.py`.** `every` ranks a
  problem the user never attempted by its id alone, ahead of every attempted
  one. So the query returns the card's problems the user never attempted, by
  id, cut at `size` past a rung per template and every problem a sitting left
  unsubmitted. A second cut returns as many again of the easy ones, plus one.
  The problems the user's log names are read by id beside them, and `ladder.py`
  sorts the union. A template's covering rows are cut the same way. Its rung is
  its first covering problem written for it, then offered by the selector, then
  by id, past every problem the run skipped. So the covering query returns that
  many plus one per template, and every covering problem the user attempted.
  `ladder_rows.py` holds both queries, and `tests/test_ladder_rows.py` pins
  that the ladders equal the whole corpus's.
- **The ladder's rules stay in `ladder.py`** and run over the rows the
  queries return: a template's covering order, the easy rung, the opening
  rung, skipped problems last, requiredness and gaps. `tests/test_ladder.py`
  pins them. SQL holds only the fill's order, since that order needs every
  candidate of the technique.
- **The user's side is read from the user's own log**, by `user_id`: attempts,
  sittings, card runs, recalls, claims and labels. A problem the log names is
  read by id, as a head. No table stores a per-user aggregate, since
  `attempts` and `sittings` already hold every fact one would copy.
- **The author pages and `climb` keep their reads of the whole corpus.** Each
  summarizes the corpus itself, and each runs seldom.
- **The view's refresh is left to measure.** Which request pays a refresh is
  deferred until the views run on prod's corpus. On 2026-11-30, on the corpus
  of prod's size that `tests/corpus_at_scale.py` builds, refreshing both views
  cost 64 ms locally, and a read finding the version unmoved 0.4 ms.
- **Only a started card's ladder is built.** A card with no run is not
  started and not met, whatever its ladder holds, and its row on the cards
  list shows nothing of the ladder. So `/api/cards` and `/api/pick` read
  ladder rows for the started cards alone, and a user who started none reads
  none. On 2026-11-30 this took each route from 21–24 ms to 8 ms for a fresh
  user, under load. The status of a card not started carries no `ladder`.
- **The cards list sends each card's row and nothing more.** A row carries
  no brief, no form and no case, since the card's own page shows those. Each
  template is one recall mark, sent once one form of the card was recalled.
  `CardStore.headed` reads the cards without their templates' cases, and
  marks each template `recallable` by whether a case exists. On 2026-11-30
  the list's answer fell from 349 KiB to 16 KiB, and decoding the cases had
  cost each of `/api/cards` and `/api/pick` about 6 ms.

### Each route's reads

`/api/board` answers the technique rows, the pick and the cards the board shows
alone. The three read the same cards, log and started ladders, which `gathered`
in `picks.py` reads once. On 2026-11-30 this cut their CPU from 15 ms to 7 for
a fresh user, and from 58 to 36 for a log of 23 attempts. Sending the shown
cards alone cut the answer from 33 KiB to 10 fresh, and from 34 KiB to 13 with
the log. `/api/cards` stays whole for the screens showing every card. A failed
pick fails the request.

| Route | Corpus rows read | User rows read |
|---|---|---|
| `/api/board` | `served_problems` counted per code; the problems the log names; the judgement items it answered, with their cards; as `/api/cards`, and the problems written for a template due | attempts, claims, labels, judgements, and as `/api/cards` |
| `/api/cards` | each started card's covering rows and cut fill | attempts, sittings, runs, recalls |
| `POST /api/pick` | as `/api/board`'s pick | as `/api/board`'s pick |
| `/api/cards/{slug}` | one card's rows, and its probes cut by `LIMIT` | as `/api/cards` |
| `/api/projection` | the problems the log names, with their standing ratings | attempts, sittings, claims, labels |

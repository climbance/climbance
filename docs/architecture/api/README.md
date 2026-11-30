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
  `/api/cards`, `/api/pick`, `/api/rating`, `/api/projection`, the snapshot
  answering 304, and one sync with an empty outbox.
- **Prod's server does the same work 3.2 times slower than the author's
  machine, so the budget is 10 ms there.** On 2026-11-30 each of the board's
  requests was sent one at a time, in prod and locally, over corpora of nearly
  equal size: 1,084 and 1,088 problems. Prod took 4.0 s and the author's
  machine 1.24 s, after removing the 65 ms network round trip from each prod
  request. The factor per request ran from 2.7 for the snapshot to 3.8 for
  `/api/cards`.
- **`tools/load_board.py` measures the budget against one running API
  process.** Each simulated user is a fresh user sending a board load's
  requests one after another. The tool prints each request's cost alone and
  the board loads a second all users complete together.
- **The first run, on 2026-11-30, measured 1,268 ms per board load and 1.07
  board loads a second.** It ran 8 users for 30 s on the author's machine.
  `/api/projection` took 30% of the load, `/api/cards` 20%, `/api/pick` 19%,
  `/api/board` and the snapshot 13% each, and the rest 4%.
- **`tests/test_load_budget.py` fails when one board load costs more than
  10 ms in-process.** It builds a synthetic corpus and content of prod's size
  in the test database, so its reading does not depend on any developer's
  copy. The test is marked as an expected failure until the views derived from
  the corpus are cached, and its first reading was 1,102 ms.
- **The budget test runs alone, through `just budget` and a CI job of its
  own.** Beside the suite's other workers it would time their load rather than
  the board's. The CI runner's speed against the author's machine is not
  measured yet. It is read from the job's first passing run, before the
  budget gates a commit.

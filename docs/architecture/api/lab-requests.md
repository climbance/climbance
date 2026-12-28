# Lab requests

How the API runs a request through a system of the [lab](lab.md) in simulated
time, and what it records.

## The routes

| Route under `/api/labs/{id}` | Answers |
|---|---|
| `POST /requests` | The request as it starts |
| `GET /requests/latest` | The lab's latest request, running or ended, or null |
| `POST /requests/{request}/cancel` | The request once it has ended |
| `POST /requests/{request}/fast-forward` | The request as it is, its simulated waiting over |
| `GET /requests/{request}/calls/{call}` | The prompt a call sent and the reply it got |
| `GET /requests/{request}` | One recorded request, such as a case of a [check](lab-checks.md) |
| `GET /changes` | The latest request and the latest [check](lab-checks.md), then again at each change in the lab |

- **A send is answered once the system is accepted, and starts no sandbox.** The
  code loaded as it was [applied](lab-code.md), so the stored inputs decide
  what runs. The request then runs apart from the browser's
  connection.
- **A lab runs one request at a time.** A second send is refused with a 409, and
  so is any send during a [check](lab-checks.md). An index on `lab_requests`
  holds the rule in the database too.
- **The page mints `client_id`, and a repeated id answers that request**, while
  it runs and after, also once the lab was edited. A send whose answer was lost
  can then be repeated.
- **A cancelled request keeps the results it had.** Cancelling a request that
  has ended changes nothing.
- **A lab has one stream of changes, which every page of the lab watches.** It
  sends the latest request as it is, then again at each change. It stays open
  between requests, so a page sees a request another device sent. Reading it
  changes nothing in the lab.
- **The changes are server-sent events, each holding the whole request.** A
  page that lost its connection opens the stream again and misses nothing. A
  request with large values sends them again at each change.
- **A stopping server waits 8 seconds for open streams, then closes them.**
  Docker kills a container after 10 seconds. The development server waits 1
  second, since every reload would wait for an open page.

## The lab's clock

- **A lab has one clock, in simulated seconds.** `clock` on the lab holds the
  time of the last recorded step. A request starts at the time the one before
  it ended, so the lab has one continuous history.
- **One simulated second passes in one real second.** `SIMULATED_SECONDS_PER_MS`
  turns one millisecond of a worker's execution into one simulated second. The
  two scales are first guesses, to be adjusted once the lab is in use.
- **Fast-forward ends the simulated waiting of the running request.** The clock
  then reaches each moment as soon as the server knows it. A worker's code
  still takes its real time, and the simulated times stay the same. The next
  request starts at normal speed.
- **A delivery takes one simulated second**, whatever the value's size, and the
  delivery to the answer does too. The author chose the figure so that a
  watcher can follow a value.
- **The clock never passes a step the server has yet to take.** It runs to the
  next known moment and waits there. A sandbox that starts late, or a write
  that is slow, delays the request and changes no simulated time.
- **An answer gives the clock twice.** `clock` is the time as it was read, and
  `clock_until` the moment the clock runs to before the next step. A page can
  move a value between the two without asking again.

## An unfinished system

A system is unfinished most of the time someone builds it. `startable` in
`src/climb/lab/system.py` gives the part of a system that a request runs.

- **A worker is idle where a required input has no connection.** The stored
  [inputs of its code](lab-code.md#the-inputs-of-a-worker) say which inputs are
  required.
- **A worker that receives from an idle worker is idle too**, also through an
  optional input. A worker starts when every connected input has its value.
- **A connection to an input the code lacks carries nothing.** The learner can
  remove a parameter first and the connection later. A loop through that
  connection is no loop.
- **An idle worker receives no value and has no operation.** The end of the
  request would otherwise record its work as cancelled.
- **The answer can come from no worker, or from an idle one.** The request then
  ends as finished, with no delivery to the answer. A worker that returned None
  has a delivery.
- **`idle` lists each idle worker, its unconnected inputs and the cause.** The
  cause is the worker that misses an input: itself, or the first it waits for.
- **The reasons are worked out from the revision, which keeps the inputs of each
  worker.** A later edit of the lab then changes no earlier request.

## A running request

- **An operation starts once its last input has arrived and the compute unit is
  free.** A lab has one compute unit, so one operation works at a time.
  Operations ready at the same moment start in the order of the system.
- **An operation runs its code at once, and its result waits.** The code takes
  milliseconds and the operation as many simulated seconds. The output leaves
  when that time has passed on the lab's clock.
- **The sandbox starts while the last input is on its way.** On 2026-12-24 the
  container was ready after 118 ms at the median and 207 ms at most, over ten
  starts on a 12-core laptop without gVisor. The server's figure is not measured
  yet, and the API logs each start.
- **The sandbox ends as soon as the code has run.** The broker has four slots
  for every lab, and a request holding its sandbox through the simulated time
  would keep other labs waiting. A real wait for a model does hold a slot.
- **The sandbox stays open during a real wait for a model.** The alternative
  ends it at the call, and runs the code again with the recorded replies. That
  holds no memory, and code reading a random number or the clock could take
  another path. The choice is made again before the lab opens to learners. A
  worker's code reads the same under either.
- **A worker that ended its own process took the time the API measured**, since
  the sandbox reported none. Its waits for a model count as simulated waits.
- **One API process runs the requests, in memory.** A second process would read
  the first one's requests as abandoned. The deployment runs one.
- **A request the server stopped running is interrupted.** The next read or send
  finds it running in the record and nowhere else, and ends it at the last
  recorded step. A sandbox that fails midway interrupts its request too. An
  interrupted request is not started again.
- **Leaving the page changes nothing.** The request runs to its end.

## A wait for a model

[A call to a model](lab-models.md#a-call-to-a-model) gives what the worker's
code sees.

- **A call has a simulated wait, set as it is sent.** The provider's real speed
  then changes no simulated time. An operation takes the time of its code and
  the wait of each call.
- **The code runs ahead of the clock.** It goes on as soon as the real reply is
  there, so the sandbox stays open for real work and real waits alone. A call
  carries the time of the code before it, which gives the moment it was sent.
- **The clock runs to the moment the reply is due, and stops there for a late
  one.** Fast-forward reaches that moment at once and makes no reply arrive
  sooner.
- **A cancel during a wait ends the sandbox and the request at once.** The
  request ends at the time the clock shows. The [call](lab-calls.md) goes on
  without it.
- **A server that stops during a wait interrupts the request.** The reply is
  lost, and the broker stops the sandbox once the connection has closed.
- **[Lab calls](lab-calls.md) gives how each call is recorded and shown.**

## The recorded requests

A request is recorded as it runs, one transaction a step.

| Table | Holds |
|---|---|
| `lab_revisions` | One version of a system, once per lab, and its output worker |
| `lab_revision_parts` | Each input and each worker of a revision, with its id and its name then |
| `lab_revision_workers` | The [revision of each worker](lab-code.md#the-revisions-of-a-worker) in a revision of the lab |
| `lab_revision_connections` | Each connection of a revision |
| `lab_requests` | The revision a request runs on, its state, and when it started and ended |
| `lab_operations` | Each operation: its worker, state, start, end and error |
| `lab_values` | Each value, given to the request or returned by an operation |
| `lab_deliveries` | Each value sent to an input or to the answer: when it left and arrives |

- **A request and an operation are completed once.** Each is written as it
  begins and updated until it ends. A trigger then refuses every change. The
  other tables are append-only.
- **An operation exists once a value is on its way to it.** Its state is
  `receiving` until it starts, which covers a wait for the compute unit.
- **A delivery is stored, where the connections alone would give today's.** A
  worker that runs twice in one request, or takes a list one item at a time,
  receives values the connections do not tell apart.
- **A value is stored once, however many workers receive it.**
- **A system is rows and never one JSON value.** The database then refuses a
  connection to a missing worker, or an operation of one. A new kind of
  component adds a table, where JSON would leave every old shape to be read.
- **An operation names its revision.** A worker edited while a request runs
  can leave one request with operations of two revisions. Today an edit waits
  for the next request, so the operations of one request share a revision.
- **An output over 64 KB is cut in the record, as text.** `cut_from` gives the
  full size, and `cut_inputs` names the inputs the output reached. The next
  worker still receives the whole output.
- **A request's inputs are never cut.** The lab opens on them again. Inputs
  over 1 MiB together are refused before a worker runs.
- **A request is read in one snapshot.** A step written between two queries
  would show a delivery to an operation the first query missed.
- **A step locks the lab's row first, and so does an erasure.** An account can
  then be erased while its request runs. The request stops at its next step.

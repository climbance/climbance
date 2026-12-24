# Lab

The routes under `/api/lab` and `/api/labs`, which the
[lab's page](../web-app/pages/lab/README.md) reads.
[ADR 0001](../decisions/0001-one-application.md) gives why the lab is a module
of this application.

- **The routes are the `lab` feature.** [Sign-in](sign-in.md) gives how a
  deployment switches a feature on. Until then the routes answer the author
  alone, and a signed-in learner receives 404.
- **The feature check sits on the router**, so a route added later is guarded
  without a check of its own.
- **`GET …/workers/{name}/revisions` lists each different code the worker had
  in the lab's revisions**, numbered from 1, oldest first. An edit no request
  ran is not listed.

## A user's labs

A user can have several labs, each with its own system and history. The tables
`labs`, `lab_workers`, `lab_inputs` and `lab_connections` hold them, edited in
place.

- **`GET /api/lab` answers the user's lab, copied from the starter on the first
  visit.** A later starter changes no existing lab. No route creates a second
  lab yet.
- **A new lab records the starter as its first revision**, so an edit made
  before any request can be discarded.
- **Every other route names its lab, as `/api/labs/{lab_id}/…`.** Another
  user's lab reads as missing.
- **`PUT` on `…/workers/{name}` and `…/inputs/{name}` saves one part**, with
  the version the edit was made on. A save on an older version is refused with
  a 409, since another device saved the part first.
- **Each part has its own version**, so edits to different parts never
  conflict.
- **A save repeated after its answer was lost changes nothing.** The part
  already holds the text.
- **An input's text is kept as typed**, readable or not. Its `kind` says
  whether a request reads the text as text or as JSON.

## A request through a system

`POST /api/labs/{lab_id}/requests` runs a request through the lab, records it
and answers from the record. The engine names no particular system.

```json
{
  "client_id": "<minted by the page>",
  "versions": {"workers": {"splitter": 4}, "inputs": {"report": 1}}
}
```

- **A request names the version of each part its page shows.** Another version
  in the lab is refused with a 409. The request would otherwise run code
  the page does not show.
- **A connection starts at a system input or at a worker, and ends at one
  named input of a worker.** It delivers the value unchanged. System inputs
  and workers share one set of names, so `source` names one thing.
- **A wrong system is refused with a 422 before any operation starts.** The
  message lists the reasons, one per line. A loop, an unknown name or two
  connections to one input is refused before the sandbox starts.
- **Each reason names the worker at fault**, or none where the reason concerns
  the whole system. A worker that hangs or crashes as it loads ends the
  session, so the later workers do not load. Their reasons name no worker.
- **A worker's own inputs are checked once the session has loaded it.** The API
  process never parses a learner's code. An input with a default can stay
  unconnected.
- **A failing worker ends the request.** Its error is the request's, and the
  operations that had not run are cancelled.
- **Every worker runs, including one whose output nothing receives.**
- **Each operation runs in a session of its own.** A worker's globals never
  reach the next request, or another worker.
- **A revision is a hash of the system's code, connections, inputs and
  output.** Undoing an edit gives the earlier revision again, where a running
  number would name one system twice.
- **[Lab requests](lab-requests.md) gives how a request runs**: the lab's
  clock, the order of the operations and what is recorded.
- **No cap counts a user's requests.** The author alone reaches the route, and
  the broker runs one session at a time. A cap is needed before a deployment
  switches the `lab` feature on.

## The starter

A splitter turns a report into passages, and a ranker returns the passage that
shares the most words with the question. The code that runs a system knows
nothing of the starter, so another starter is a change of data.

- **The starter answers its sample question wrongly on purpose.** The splitter
  separates each heading from its text, so every pressure passage scores the
  same and the ranker returns the first. The learner finds the cause in the
  traces and repairs the splitter.
- **The sample question names a section other than the first**, since the
  starter is right about the first one by chance.
- **The starter's code and report say nothing of the flaw.** A hint would
  leave the learner nothing to find.
- **The report is short enough to read in full.** The lab does not say that an
  answer is wrong, so the learner checks the answer against the report.

## A session of workers

A session runs a set of workers in one sandbox. A worker is a piece of Python
the learner wrote, and an operation is one worker's work on one set of inputs.

- **A session knows workers by name and nothing of the system they belong
  to.** The caller chooses the workers, the order of the operations and each
  operation's inputs. A system can then change shape with no change here.
- **The caller ends the session.** Closing it stops the process and frees the
  broker's slot.
- **A worker is the one public function in its code, and its parameters are
  its named inputs.** A helper's name starts with an underscore. Code with no
  public function, or with several, answers an error that says so.
- **Every worker is loaded once, in one process.** A worker's globals
  last until the session ends. A process per worker was rejected for
  now, since the workers of one session belong to one learner. A worker that
  interferes with another misleads only its own author.
- **A duration is the elapsed time of the worker's function alone.** Loading
  the code, starting the container, encoding the output, relaying it and
  waiting for a model are left out. The session answers milliseconds, and the
  conversion to simulated time belongs to the code that runs a system.
- **An operation answers its output or an error.** The output has to be JSON
  under 1 MiB. An exception answers its traceback over the worker's own lines,
  and the session goes on.
- **An operation whose code runs for more than 5 seconds answers an error, and
  the session goes on.** The entry process interrupts the worker. A worker that
  ignores the interruption is stopped with its process, which ends the session.
- **A worker that exits or exhausts the memory ends the session.** The
  operation answers an error naming the worker.
- **A session runs through the broker where its caller names one, and in a
  local subprocess otherwise.** The entry process is the same, so a
  worker answers the same output in each.

The entry process reads one JSON line at a time and answers each with one line:

```text
→ {"workers": {"<name>": "<code>"}, "limit_ms": 5000}
← {"ready": true}
← {"inputs": ["<parameter>"], "optional": []} or {"error": "..."}, a line per worker
→ {"worker": "<name>", "inputs": {"<parameter>": ...}}
← {"call": {"prompt": "...", "tier": "small"}, "elapsed_ms": 0.4}, for each call to a model
→ {"text": "..."} or {"failed": "..."}
← {"output": ..., "elapsed_ms": 1.2} or {"error": "...", "elapsed_ms": 1.2}
```

## A call to a model

A worker's code calls a model and waits for its reply:

```python
from lab import call_model


def answer(passage, question):
    reply = call_model(f"{passage}\n\n{question}", tier="small")
    return reply.text
```

- **No model is connected yet.** `LabRuns` takes the models, and the server
  gives none, so each call raises `ModelError` there. The tests use a fake
  model. **Planned**: a real model for each tier.
- **The code names a tier, `small` or `large`, and no default stands in for
  it.** Choosing the tier is one of the main decisions in a lab.
- **The reply is an object with a `text`.** The tokens or the cost of a call
  can then join it without a change in any worker's code.
- **The API makes the call.** The sandbox has no network and no credentials, so
  the entry process writes the call as a line and reads the reply as one.
- **The sandbox stays open during the wait.** Running the code again with the
  replies it already had could take another path, since code can read the clock
  or a random number. It would also count its first part twice.
- **A failed call raises `ModelError`, which the code can catch.** An unknown
  tier, and a prompt or a reply over 1 MiB, fail the call too.
- **The 5 seconds cover every part of the code together, and no wait.** A loop
  of calls would otherwise get 5 new seconds after each reply.
- **An operation has 300 seconds of real time, its waits included.** Past them
  it answers an error that says so, and the session ends. A loop of calls would
  otherwise hold the broker's slot.
- **A call is refused while the code loads.** Loading comes before the request
  is recorded, and again for each operation.
- **A call is refused from any thread but the worker's own.** The limit is held
  on that thread alone. Two calls would also wait on one line.
- **The API checks the sandbox's lines itself.** The worker shares a process
  with the entry process and could write a line of its own. The API measures
  the code's time, the operation's time and each text. A second line during a
  wait stops the worker.

## The import boundary

- **The lab imports neither Algorithms nor Knowledge.** An import contract in
  `pyproject.toml` forbids the submissions, the sittings, the mastery, the
  user's log and the knowledge packages.
- **The lab imports nothing of the runner.** The runner judges submissions,
  and the lab reaches the broker through `climb.lab.session`.
- **The contract covers direct imports.** The shared `climb.api.context` reads
  the session through `climb.log`, which also holds the attempts. A contract
  over indirect imports would refuse the session check itself.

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
- **`GET …/workers/{id}/revisions` lists each different code the worker had
  in the lab's revisions**, numbered from 1, oldest first. An edit no request
  ran is not listed.

## A user's labs

A user can have several labs, each with its own system and history. The tables
`labs`, `lab_parts`, `lab_workers`, `lab_inputs` and `lab_connections` hold
them, edited in place.

- **`GET /api/labs` lists the user's labs, the last used first.** A lab is used
  when it is created and when a request is sent. An edit does not count, since
  an edit stores no time.
- **`GET /api/lab` answers the lab last used**, and creates an open lab for a
  user with none. The lab's page opens on it.
- **`GET /api/labs/{lab_id}` answers one lab.** An open page rereads its lab
  there, since the lab last used can be another one.
- **Every other route names its lab, as `/api/labs/{lab_id}/…`.** Another
  user's lab reads as missing.
- **`PUT` on `…/workers/{id}` and `…/inputs/{id}` saves one part**, with
  the version the edit was made on. A save on an older version is refused with
  a 409, since another device saved the part first.
- **Each part has its own version**, so edits to different parts never
  conflict.
- **A save repeated after its answer was lost changes nothing.** The part
  already holds the text.
- **An input's text is kept as typed**, readable or not. Its `kind` says
  whether a request reads the text as text or as JSON.

## The parts of a lab

- **Each worker and each input is a part with an id of its own.** Connections,
  revisions, operations and the routes name a part by its id. A renamed worker
  then keeps its connections, its earlier code and its past requests.
- **`lab_parts` holds the id, the kind and the name of every part, and a table
  per kind the rest.** A connection can start at a part of any kind, and a
  foreign key needs one table to point to.
- **An id is unique within its lab, and so is a name.** The engine mints the
  ids as it copies a scenario. A scenario names its parts, since people write
  it.
- **`PUT /api/labs/{lab_id}/places` saves where parts stand on the canvas**, for
  every part moved together. `lab_parts` holds a part's place, and `labs` holds
  the Answer's, since the Answer is not a part.
- **A place has no version, and the last move of a part stands.** A lost move
  costs one drag, where a lost edit of code costs work.
- **A place is outside the revision and the part's version**, so a move never
  blocks a request.
- **A lab is created with no places, and the first page to open it gives them.**
  That page sends `unplaced_only`, which leaves every part that has a place. A
  second page opening the lab at once then reads the first one's places.

## Scenarios

A lab starts from a scenario: a first system, a sample of each of its inputs,
a title and a description. The code that runs a system never asks which
scenario its lab came from.

- **A scenario is a challenge or an open lab.** A challenge states a goal in
  one or two sentences. An open lab has none, and one with a goal is refused.
- **`POST /api/labs` creates a lab from a scenario.** Starting a scenario again
  creates another lab and keeps the earlier one.
- **The page mints `client_id`, and a repeated id answers the lab it created.**
  A double press, or a create whose answer was lost, then leaves one lab.
- **A lab keeps its own copy of the scenario's system.** A later change to the
  scenario leaves the learner's work alone.
- **A lab stores the scenario's id, and its goal is read from the scenario.** A
  corrected goal then reaches the labs already started.
- **The challenges are [seeded](../content-repo/challenges.md) from the private
  content.** A retired challenge can no longer be started, and its labs keep
  its title and goal. A create repeated after the retirement still answers its
  lab.
- **A lab whose scenario the store lacks still opens**, with `about` null. The
  stored id is no foreign key, since the open lab has no row.
- **A new lab records the system as its first revision**, so an edit made
  before any request can be discarded.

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
  named input of a worker.** It delivers the value unchanged. The store
  refuses a connection from or to a part the lab does not have.
- **A wrong system is refused with a 422 before any operation starts.** The
  message lists the reasons, one per line. A loop, an unknown name or two
  connections to one input is refused before the sandbox starts.
- **Each reason gives the id of the worker at fault**, or none where the reason
  concerns the whole system. A worker that hangs or crashes as it loads ends the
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
  output, with the id and the name of each part.** Undoing an edit gives the
  earlier revision again, where a running number would name one system twice.
- **[Lab requests](lab-requests.md) gives how a request runs**: the lab's
  clock, the order of the operations and what is recorded.
- **No cap counts a user's requests.** The author alone reaches the route, and
  the broker runs one session at a time. A cap is needed before a deployment
  switches the `lab` feature on.

## The open lab

The open lab's scenario is in the engine, in `src/climb/lab/open_lab.py`, so a
copy of the engine without the private content has a lab. A splitter turns a
report into passages, and a ranker returns the passage that shares the most
words with the question.

- **The system answers its sample question wrongly on purpose.** The splitter
  separates each heading from its text, so every pressure passage scores the
  same and the ranker returns the first. The learner finds the cause in the
  traces and repairs the splitter.
- **The sample question names a section other than the first**, since the
  system is right about the first one by chance.
- **The system's code and report say nothing of the flaw.** A hint would
  leave the learner nothing to find.
- **The report is short enough to read in full.** The lab does not say that an
  answer is wrong, so the learner checks the answer against the report.

## A session of workers

A session runs a set of workers in one sandbox. A worker is a piece of Python
the learner wrote, and an operation is one worker's work on one set of inputs.

- **A session knows workers by name and nothing of the system they belong
  to.** A worker's errors say its name, and an id would tell the learner
  nothing. The caller chooses the workers, the order of the operations and each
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
← {"call": {"prompt": "...", "tier": "small", "expects": null}, "elapsed_ms": 0.4}, for each call to a model
→ {"text": "...", "input_tokens": 9, "output_tokens": 4}, with "failed" where it did
← {"checked": null, "elapsed_ms": 0.6}, or why a reply did not match its class
← {"output": ..., "elapsed_ms": 1.2} or {"error": "...", "elapsed_ms": 1.2}
```

`call` is a worker's [call to a model](lab-models.md).

## The import boundary

- **The lab imports neither Algorithms nor Knowledge.** An import contract in
  `pyproject.toml` forbids the submissions, the sittings, the mastery, the
  user's log and the knowledge packages.
- **The lab imports nothing of the runner.** The runner judges submissions,
  and the lab reaches the broker through `climb.lab.session`.
- **The contract covers direct imports.** The shared `climb.api.context` reads
  the session through `climb.log`, which also holds the attempts. A contract
  over indirect imports would refuse the session check itself.

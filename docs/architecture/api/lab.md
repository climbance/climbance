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

## A user's labs

A user can have several labs, each with its own system and history. The tables
`labs`, `lab_parts`, `lab_workers`, `lab_inputs` and `lab_connections` hold
them, edited in place.

- **`GET /api/labs` lists the user's labs, the last used first.** A lab is used
  when it is created and when a request is sent. An edit does not count, since
  an edit stores no time.
- **`GET /api/labs/{lab_id}` answers one lab**, read in one repeatable-read
  transaction. A lab is stored in several tables, and an edit between two
  queries would give an answer from a function the list leaves out.
- **Every other route names its lab, as `/api/labs/{lab_id}/…`.** Another
  user's lab reads as missing.
- **`PUT` on `…/workers/{id}` and `…/inputs/{id}` saves one part**, with
  the version the edit was made on. A save on an older version is refused with
  a 409, since another device saved the part first.
- **A worker's save changes its draft**, and [an apply](lab-code.md) makes the
  draft the code requests run.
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
  ids as it copies a scenario, and the page that of [a function it
  adds or copies](lab-placing.md). A scenario names its parts, since people
  write it.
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

## Changing a connection

`PUT /api/labs/{lab_id}/connections` changes the source of one or more inputs,
and of the answer. `src/climb/lab/connecting.py` holds it.

```json
{"inputs": [{"worker": "<ranker>", "input": "passages", "old": "<splitter>", "new": null},
            {"worker": "<ranker>", "input": "texts", "old": null, "new": "<splitter>"}],
 "answer": {"old": "<ranker>", "new": "<judge>"}}
```

- **Each change names the source the page showed and the new one.** A null
  `old` is an empty input, and a null `new` deletes the connection.
- **Another source in the lab than `old` refuses the save with a 409.** The
  connections need no version, and two devices that change different inputs
  keep both changes.
- **An input that already has the new source counts as saved**, so a save
  repeated after its answer was lost changes nothing.
- **The changes of one save are stored together or not at all.** A connection
  moved to another input is two changes, and half of them would lose it.
- **A new connection that closes a loop is refused with a 422**, which names the
  functions in the loop. A save that only deletes is not checked, since it can
  be how a loop is repaired. Applied code can close a loop too, by gaining an
  input, so a request checks again.
- **A connection to an input the applied code lacks is accepted**, and a request
  ignores it. The input can stand in the draft and wait to be applied. Undo also
  has to bring back such a connection once it was deleted.
- **The answer comes from a worker**, never from one of the system's inputs.

## Scenarios

A lab starts from a scenario: a first system, a sample of each of its inputs,
a title and a description. The code that runs a system never asks which
scenario its lab came from.

- **A scenario is a challenge or an open lab.** A challenge states a goal in
  one sentence and its requirements as a list. An open lab has neither.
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
- **A new lab records the system as its first revision**, and the code of each
  worker as that [worker's first
  revision](lab-code.md#the-revisions-of-a-worker).

## A request through a system

`POST /api/labs/{lab_id}/requests` runs a request through the lab, records it
and answers from the record. The engine names no particular system.

```json
{
  "client_id": "<minted by the page>",
  "versions": {
    "workers": {"<splitter>": 4}, "inputs": {"<report>": 1},
    "names": {"<splitter>": "splitter", "<report>": "report"},
    "connections": [{"source": "<report>", "worker": "<splitter>", "input": "report"}],
    "output": "<splitter>"
  }
}
```

- **A request names each worker's revision and each input's version as its page
  shows them**, with the names and the connections. A lab that differs refuses
  the request with a 409. The request would otherwise run a system the page does
  not show.
- **A connection starts at a system input or at a worker, and ends at one
  named input of a worker.** It delivers the value unchanged. The store
  refuses a connection from or to a part the lab does not have.
- **A wrong system is refused with a 422 before any operation starts**, such as
  one whose connections form a loop. The message lists the reasons, one per
  line.
- **An [unfinished system](lab-requests.md#an-unfinished-system) runs as far as
  it can.** A worker that misses a required input is left out.
- **A failing worker ends the request.** Its error is the request's, and the
  operations that had not run are cancelled.
- **A worker whose output nothing receives runs too**, and fails the request if
  it fails.
- **Each operation runs in a session of its own.** A worker's globals never
  reach the next request, or another worker.
- **A revision is a hash of the system's code, connections, inputs and
  output, with the id and the name of each part.** Undoing an edit gives the
  earlier revision again, where a running number would name one system twice.
- **[Lab sessions](lab-sessions.md) gives how the sandbox runs the workers.**
- **[Lab requests](lab-requests.md) gives how a request runs**: the lab's
  clock, the order of the operations and what is recorded.
- **[Lab checks](lab-checks.md) gives how a challenge's cases are run** through
  a lab's system, and when it passes.
- **No cap counts a user's requests.** The author alone reaches the route, and
  the broker runs four sessions at a time. A cap is needed before a deployment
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

## The import boundary

- **The lab imports neither Algorithms nor Knowledge.** An import contract in
  `pyproject.toml` forbids the submissions, the sittings, the mastery, the
  user's log and the knowledge packages.
- **The lab imports nothing of the runner.** The runner judges submissions,
  and the lab reaches the broker through `climb.lab.session`.
- **The contract covers direct imports.** The shared `climb.api.context` reads
  the session through `climb.log`, which also holds the attempts. A contract
  over indirect imports would refuse the session check itself.

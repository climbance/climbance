# Lab code

Each worker of a [lab](lab.md) has two copies of its code. The draft is the
code as the learner types it, and requests run the applied code. `lab_workers`
holds the draft, and names the applied code by its revision.

- **A draft is saved as it is typed, and runs only once it is applied.** Code
  that ran as it was typed would run half written.
- **The draft has a version, and the applied code a revision.** A save names the
  draft's version, and a request the revision. A draft typed on another device
  then blocks no request.
- **One worker is applied at a time.** An unfinished draft of another worker
  stays a draft.
- **A new lab starts with each draft equal to its applied code.**

## Applying a draft

`POST /api/labs/{lab_id}/workers/{id}/apply` makes a worker's saved draft its
applied code. The body gives the draft's version as `draft_version` and the
revision it replaces as `worker_revision`. The answer is the worker.

- **The draft is loaded in a session first.** Code that cannot load is refused
  with a 422. The error names the line, and the applied code stays.
- **Another version of the draft in the lab is refused with a 409**, since the
  page does not show it. An apply is refused in the same way when another device
  applied other code meanwhile.
- **The code that was loaded is applied**, also where the draft changed
  meanwhile.
- **An apply that gets no sandbox answers a 503 and keeps the draft.** The
  broker lets a session wait 30 seconds for one of its four slots. The answer
  then says that the lab is busy.
- **An apply repeated after its answer was lost changes nothing.**
- **Code that no longer fits its connections is applied.** The learner may
  change the connections next, and a request says which input is missing.

## The revisions of a worker

`lab_worker_revisions` holds each code a worker had applied, with a `revision`
that counts from 1 for each worker. Other tables name a revision by
`worker_revision`.

- **A revision is recorded as its code is applied**, whether a request runs it
  or not. The first code of a new worker is its first revision.
- **Code the worker had before gives its earlier revision again.** The same code
  under two numbers would read as two different versions.
- **The lab and its own revisions name a worker's revision** and hold no code.
  A change of one worker leaves the revisions of the others alone, which shows
  what a later result still rests on.
- **The number is part of the key.** The database then refuses a lab that names
  a revision the worker does not have.
- **A removed worker keeps its revisions**, for its return and for the requests
  that ran them.
- **`GET /api/labs/{lab_id}/workers/{id}/revisions` lists them**, oldest first.

## The inputs of a worker

`lab_worker_revision_inputs` holds the parameters of each revision's code, in
their order, and whether each has a default.

- **They are stored as the code is applied**, since the session that loads the
  code reads them. The API process never parses a learner's code.
- **They decide which workers [a request can
  run](lab-requests.md#an-unfinished-system)**, so a send starts no sandbox for
  the check.
- **A new lab copies them from its scenario.** The seed stores a challenge's
  with it. The open lab lists its own, and a test compares them with its code.

## The name of a worker

A worker has a name on the canvas, and its code always defines `run`. The name
`main` would suggest a whole program, where a worker is one step that takes
values and returns one.

- **The code never holds the worker's name.** A rename then changes no code, and
  code copied to another worker runs there unchanged. A name in the `def` line
  could also differ from the one on the canvas.
- **`PUT /api/labs/{lab_id}/workers/{id}/name` renames a worker**, and answers
  the name as stored. It starts no sandbox and changes no version.
- **A name is one Python takes for a parameter, of at most 64 characters.** An
  input can be named after the worker it receives from, and a model can choose
  a tool by its name. Another name is refused with a 422 that says why.
- **Two parts of a lab never share a name**, whether workers or inputs.
- **The last rename stands**, also where another device renamed the worker.
- **A request names the parts as the page shows them, in `versions.names`.** It
  is refused with a 409 where a name differs, since the traces would otherwise
  name parts the page does not show.
- **A revision keeps the names it ran with.**

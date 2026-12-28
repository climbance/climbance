# Lab code

Each worker of a [lab](lab.md) has two copies of its code. The draft is the
code as the learner types it, and requests run the applied code. `lab_workers`
holds both, as `draft` and `code`.

- **A draft is saved as it is typed, and runs only once it is applied.** Code
  that ran as it was typed would run half written.
- **Each copy has its own version**, `draft_version` and `version`. A save names
  the draft's version, and a request the version of the applied code. A draft
  typed on another device then blocks no request.
- **One worker is applied at a time.** An unfinished draft of another worker
  stays a draft.
- **A new lab starts with each draft equal to its applied code.**

## Applying a draft

`POST /api/labs/{lab_id}/workers/{id}/apply` makes a worker's saved draft its
applied code. The body gives the draft's version as `draft_version`, and the
answer is the worker.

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
- **An apply records no revision.** A request records one when it runs the code.

## The inputs of a worker

`lab_worker_inputs` holds the parameters of each worker's applied code, in their
order, and whether each has a default.

- **They are stored as the code is applied**, since the session that loads the
  code reads them. The API process never parses a learner's code.
- **They decide which workers [a request can
  run](lab-requests.md#an-unfinished-system)**, so a send starts no sandbox for
  the check.
- **A new lab copies them from its scenario.** The seed stores a challenge's
  with it. The open lab lists its own, and a test compares them with its code.

## The name of a worker

A worker has a name on the canvas, and its code always defines `run`.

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

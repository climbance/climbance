# Adding and removing a function

A [lab](lab.md) starts with the parts of its scenario, and the user adds
functions to it and removes them. `src/climb/lab/placing.py` holds the changes.

| Route | Does |
|---|---|
| `POST /api/labs/{lab_id}/workers` | Adds a function at a place, connected to a source or to none |
| `POST /api/labs/{lab_id}/workers/remove` | Removes functions and their connections |
| `POST /api/labs/{lab_id}/workers/restore` | Brings removed functions back |

Each answers the whole lab as it then is, and each repeated after its answer was
lost changes nothing.

## A new function

- **The function, its place and its connection are stored together or not at
  all.** The page mints the id, so a repeated save finds its function.
- **Its code returns its one input.** The function then works from the first
  request, and a value passes through it unchanged.
- **The code is applied as it is stored, without a sandbox.** The engine wrote
  the code, so its input is known.
- **The input is named after the source**, as in `def run(splitter)`, and is
  `value` where the function has no source. A source whose name is no Python
  name gives `value` too.
- **A connection made later renames nothing.** It would change applied code
  that no one applied.
- **The engine names the function** `function`, `function_2` and so on, by the
  first name that is free.
- **A lab holds at most 32 functions**, as a system does. One more is refused
  with a 422.

## Changes to other connections

- **Each save can carry changes to connections, stored with it or not at all.**
  [Inserting a function](../web-app/pages/lab/placing.md#inserting-a-function)
  leads a connection through it, and a half-stored insertion would cut the
  connection.
- **A change names the source the page showed.** The whole save is refused with
  a 409 where another device has given that input another source since.
- **A removal makes its changes before the functions go, and a return after they
  are back**, since a change can name them at either end.

## A removed function

- **Several functions are removed together or not at all**, and come back in the
  same way. Half of a selection would be a system the user never chose.
- **A return gives the lab its earlier revision again**, since each function
  keeps its id, its name and its code.
- **The function stays stored and is marked `removed` on `lab_parts`**, with its
  id, its applied code and its draft. An undo then brings back the code typed
  since the function was placed.
- **Its connections are deleted, and so is the answer's where it came from
  there.** The return names the ones the page showed.
- **A connection whose input got another source meanwhile stays away.** The
  function comes back without it, since a refusal would keep its code out of
  reach.
- **A removed function's name is free.** The return is refused with a 422 where
  another part has taken the name, where the connections would form a loop, or
  where the lab is full.
- **A running request finishes with the system it started with**, and earlier
  requests still open. They read the lab's revisions, which no removal changes.
- **An export leaves a removed function out**, since it holds the lab as it is.
  Its code is in the export where a request ran it. Erasing the account deletes
  it.

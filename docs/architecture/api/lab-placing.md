# Adding, copying and removing a function

A [lab](lab.md) starts with the parts of its scenario, and the user adds
functions to it, copies them and removes them. `src/climb/lab/placing.py` holds
the changes, and `src/climb/lab/copying.py` the copies.

| Route | Does |
|---|---|
| `POST /api/labs/{lab_id}/workers` | Adds a function at a place, connected to a source or to none |
| `POST /api/labs/{lab_id}/workers/copy` | Copies functions, each to a place, with the connections between them |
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

## A copied function

- **The copies, their places and their connections are stored together or not at
  all.** The page mints each copy's id, so a repeated save adds nothing.
- **A copy takes the applied code and the draft that the account holds.** The
  connections between the copied functions are copied, and no others.
- **A copy has a history of its own**, which starts with its first
  [revision](lab-code.md#the-revisions-of-a-worker). The original's earlier code
  is no code the copy had.
- **The first revision names the original and its revision then**, as
  `copied_from` and `copied_revision`. The original can change later, so its
  code no longer shows where the copy came from.
- **The engine names a copy after its original**, with the next free number:
  `splitter_2` after `splitter`, and `splitter_3` after `splitter_2`.
- **A removed original is refused with a 409**, and more than 32 functions with
  a 422. Half of a selection would be a system the user never chose.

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
- **An export leaves a removed function out of the lab**, which it holds as it
  is. The function's revisions are in the export. Erasing the account deletes
  them.

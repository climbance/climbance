# Checking a challenge

The user checks a lab's system against its challenge from the
[goal's panel](goal.md). `../../../api/lab-checks.md` gives how the engine runs
a check. `web/src/lab/checked.ts` holds what the page says of one.

## Starting a check

- **The Check button stands in the panel's top line**, so a folded panel keeps
  it in reach.
- **A lab whose challenge has no cases shows no button.** `has_cases` on the
  lab's scenario tells the page.
- **A check saves the inputs and applies the open function first**, as a send
  does. A refused code starts no check, since the verdict would be about code
  the user believes replaced.
- **An input that is no readable JSON holds up no check.** The cases bring
  their own inputs.

## A running check

- **The top line counts the cases done and the cases right.** Each requirement
  counts the cases that missed it so far.
- **Cancel and Fast-forward take the place of Send, and act on the whole
  check.** The canvas and the strip show the case that runs.
- **Every open page shows the same check**, by the stream that carries the
  requests. A reload reads the latest check, and so does a page whose stream
  dropped.
- **An edit that would end the check asks first.** The edits are applying code,
  changing a connection, and placing or removing a connected function. Undo and
  Redo of these ask too.

## The verdict

- **The top line says whether the check passed, and how many cases were
  right.** A check whose answers were right can fail on the limit on the large
  model, and the line then says so.
- **Each requirement says how many cases missed it.** The limit names the cases
  that called the large model, and how many may.
- **A check with no verdict gives its cause under the requirements**, and
  counts no missed case, since some cases never ran.
- **A verdict on an earlier system says that the system has changed**, and
  loses its colour. The engine compares what the two systems run, so a new name
  or a moved part changes nothing.
- **A check leaves the inputs unmarked.** The dot on an input compares it with
  the latest request, which after a check holds the inputs of a case.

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
- **A page that shows a case says so.** After a check, the lab's latest request
  is the last case, which ran on other inputs than those typed.
- **A check leaves the inputs unmarked.** The dot on an input compares it with
  the latest request, which after a check holds the inputs of a case.

## The report

The panel beside the canvas shows the check's report while no part is open.
`web/src/lab/Report.tsx` draws it. The report has the panel's full height, and
the goal keeps its own panel.

- **The report stands there as soon as a check starts**, and lists the cases
  once the check has ended. An open part stays open.
- **The verdict in the goal's top line opens the report**, in place of an open
  part. On a phone it turns to the panel's tab.
- **A case is named by the inputs that differ between the cases**, so a report
  that every case shares is left out.
- **A goal with a limit on the large model marks the cases that called it.** A
  check can fail on the limit with every answer right.
- **A press opens a case under its row**, and a second press closes it. A right
  case opens too, to compare with a wrong one.
- **A wrong case shows its answer over the expected one**, then the requirements
  it missed. A right case gives no expected answer.
- **An expected quote reads as a quote with its fact.** Any short quote that
  holds the fact passes, and the fact alone would read as the whole quote.
- **A wrong quote says why it is wrong.** One changed word makes a quote
  inexact, and a reader would miss it.

## An open case

- **The canvas and the part panel show the case's request**, in place of the
  latest one. The heading over the answer names the case.
- **A part opened meanwhile offers the way back to the case.**
- **The case's inputs are read and not edited.** The typed inputs stay as they
  are. The code stays editable, so the user can repair it while reading.
- **Another request takes the canvas and the strip, and leaves the case open in
  the report.** Its expected answer then stands beside the new answer. Another
  check closes the case, and so does a reload.

## Sending a case again

- **An open case has a press that puts its inputs in the lab and sends them.** A
  right case has it too, since a repair can break one.
- **The inputs stay in the lab**, so the next send repeats the question from any
  panel.
- **No verdict is given on the new answer.** Only a check judges.
- **Undo brings the earlier inputs back as one change.** An input typed in since
  keeps its text, and the change is dropped once no input is left to restore.

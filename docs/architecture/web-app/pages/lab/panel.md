# Building in the panel

The [canvas](canvas.md) is built on with a mouse. The panel of an open part
holds ordinary controls for the same changes, which serve a finger, the keyboard
and a screen reader alike. `web/src/lab/Sources.tsx` draws the pickers.

## What a part receives from

- **Each input of a function has a picker of its source**: None, one of the
  lab's inputs or another function. The Answer has one of the functions.
- **A choice makes the change a [pull](canvas.md#pulling-a-connection) would**,
  under the same name in the undo list. One control connects, replaces and
  deletes, and shows what is connected now.
- **A source that would close a loop is left out**, and so is a lab input for
  the Answer.
- **An input the code lost, or that waits for its code, is listed with the
  reason.** Its line can only be deleted there, as on the canvas.
- **A new input is typed in the code.** The panel adds none, since the editor
  stands under the pickers.

## Copying and removing

- **Two buttons copy and remove the open function**, with the undo of [the
  keys](placing.md#copying-functions).
- **Copy places the copy at once, in the free spot nearest to the original**,
  and opens it with its name selected.
- **Remove turns a phone to the canvas**, where the undo is.
- **A refusal shows in the panel on a phone**, since the strip that says it is
  under the hidden canvas.

## What a finger does not do

- **A finger moves no part**, since a drag [pans](canvas.md#moving-the-parts).
  Tidy arranges the parts, and a new function stands where the user taps.
- **A finger selects no group.** One function at a time is copied or removed.

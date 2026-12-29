# The lab's canvas

Where the parts of a lab stand on its page, and how the system is drawn.

## Where the parts stand

The lab holds a place for each part and for the Answer, in steps of a grid.
`web/src/lab/places.ts` reads and saves them.

- **A step is 16 units, the spacing of the canvas's dots at normal size.** A
  part's centre stands on a dot.
- **The page places a lab that has no places, once, and saves them.** The
  layout needs the width of each name and the models each function calls, which
  the page alone works out. `web/src/lab/arrange.ts` holds it.
- **A new lab's parts stand from left to right by what each receives from.**
  The system's inputs stand first. A worker stands one column past its last
  source, and the Answer stands last.
- **An edit to the code moves no part.** A function that gains a model can then
  reach over the part below it.
- **A failed save of the places is tried again every 10 seconds while the page
  is open.** The browser keeps none of them. An old placing saved on a later
  visit could undo a newer one.
- **A page turned back to shows the places the account holds.**

## Moving the parts

The learner decides where the parts stand, since parts that moved by themselves
would have to be found again. `web/src/lab/gestures.ts` follows the pointer.

- **A mouse that drags a part moves it, and one that drags empty canvas pans.**
  A finger always pans. Parts fill much of a phone, so a pan would often move
  one by accident.
- **Shift-click selects a part to move with others.** The selection is apart
  from the part the panel shows, which stays open. A plain click ends the
  selection.
- **Dragging a selected part moves the selection.** Dragging any other part
  moves that part alone.
- **A system input moves by its name**, since a drag of its dot [pulls a
  connection](#pulling-a-connection).
- **Alt and an arrow key move the selection one step**, or the focused part
  where nothing is selected. A pointer is then not needed.
- **The view holds still while parts move.** The opening view follows the
  system's size, and would slide the canvas under the pointer.
- **Escape puts the dragged parts back.**
- **Tidy arranges the parts as in a new lab, and fits the system in the view.**
  Only Tidy and the learner's own moves change a place.
- **A move is saved as the pointer lets go, one save at a time.** Moves made
  while a save runs go together in the next one. A page that rereads the lab
  keeps each move the account has not confirmed.

## Renaming a function

A function's name stands in the panel's heading, and `PartName.tsx` edits it.
[Lab code](../../../api/lab-code.md#the-name-of-a-worker) gives the names it
takes.

- **The pencil beside the name edits it**, and so does a double click on the
  name on the canvas.
- **Enter saves the name, and so does leaving the field.** Escape keeps the old
  name.
- **A refused name stays in the field with its reason**, ready to correct.
- **A rename is undone [as a move is](#undoing-a-change)**, and
  leaves the code as it is.

## Pulling a connection

`web/src/lab/pulling.ts` gives what letting go would do, and
`web/src/lab/wires.ts` saves it.

- **A mouse pulls from the spot right of a function, or from a system input's
  dot.** The spot is there with or without a value. A finger and the keyboard
  use the [panel](panel.md) instead.
- **The end of a connection is pulled to another input to move it**, and to
  empty canvas to delete it. One at an input the code lost is pulled the same
  way.
- **Words beside the pointer say what letting go would do**, and the empty
  inputs the connection can go to are ringed.
- **An input takes a drop on its ring or its name.** The ring alone is a few
  pixels wide once the system is zoomed out.
- **A drop on a function's body goes to its first empty required input.** Only
  a drop on the input itself replaces a connection, so none is lost by a drop
  that was not aimed at it.
- **An end let go on its own function stays as it was**, so a small slip
  changes nothing.
- **A connection that would close a loop is not made.** The page finds the loop
  by the [engine's rule](../../../api/lab.md#changing-a-connection), and the
  engine checks again.
- **A change shows at once, and is tried again every 10 seconds while the page
  is open.** The browser keeps none, as for the places. A request waits until
  the changes are saved.

## An input added to the code

While a connection is pulled, each function it can go to shows a **+** below
its inputs. A drop there adds a parameter to the function's draft and connects
to it. `web/src/lab/parameters.ts` changes the first line of `run`, and
`web/src/lab/waiting.ts` follows the names.

- **The parameter is named after the source**, with a number where the code
  uses the name already. It would hide a helper function of that name.
- **It stands after the last parameter without a default**, since Python takes
  no required one after a default. The body stays as it is, since it is the
  learner's solution.
- **A draft whose first line cannot be read takes none**, and the words beside
  the pointer say so.
- **The connection waits, solid orange, until the code is applied.** The
  account holds it as any other, and a request ignores it. It turns red once
  neither the draft nor the applied code has the input.
- **A connection moves with a renamed parameter.** It is held by the name, so a
  swap of two parameters changes nothing. One name in the place of another,
  between the same neighbours, is a rename. The connection turns red where that
  is unclear.
- **A waiting connection follows the draft, and a connected one the applied
  code.** The new name is saved once the typing rests for a second.
- **Undo removes the connection, and the parameter if it was never applied.**
  Any other code that uses the name stays.

## Undoing a change

`web/src/lab/history.ts` keeps the changes this page made on the canvas.

- **One list holds every kind of change**, so Undo takes back the latest one.
  Moving, tidying, renaming, connecting, [placing, copying
  and removing](placing.md), and the inputs of [a case sent
  again](check.md#sending-a-case-again) are the kinds. The editor keeps its own
  undo for typing. Only the undo of [an added
  input](#an-input-added-to-the-code) changes code.
- **The list lives in the page and ends with it.** The account stores none of
  it. An undo on one device would otherwise take back a change made on another,
  which the user cannot see happening.
- **Undo puts a moved part back even when another device moved it since.** An
  undo is a move, and the last move of a part stands.
- **An undo the engine refuses stays in the list.** Another part can have taken
  the old name since. The strip says why, and the user can undo again.
- **An undo of a connection another device changed since is dropped.** The strip
  says why, and the connection stays as the other device left it. Kept in the
  list, that undo would stand in the way of every earlier one. The same holds
  for a connection the engine refused.
- **Several steps by key are one change**, until a pause of a second or another
  change.
- **The undo keys act outside the panel alone.** The editor and Discard have an
  undo of their own there.

## The diagram

The system is drawn on a canvas, with its names in HTML over it.
`web/src/lab/layout.ts` works out the drawing from the lab's places, and
`web/src/lab/parts.ts` draws it.

- **A connection passes round the parts and names in its way**, wherever the
  parts stand. `web/src/lab/route.ts` finds the way. A connection crosses a
  part only where it finds no way round.
- **Two sources never share a level stretch while another way is free**, since
  the two connections would read as one.
- **A value rests where it was produced.** An input's value is the one typed
  now, and a worker's is its output in the latest request. The output worker's
  value rests at the Answer place alone, so it is drawn once.
- **The Answer place keeps the latest answer until the next request**, also
  once another function is connected to it. The one that answered then shows its
  value beside itself too.
- **A failed worker shows no value.** Its trace holds a null output, which
  would read as a returned null.
- **An item's shape shows the structure of its actual value**: text, a record,
  a list, a number or anything else. A declared type is not read, since types
  are optional and can be wrong.
- **A worker highlights no line of its code.** A trace has no field for the
  line that ran or failed.
- **A done worker looks like an idle one**, but for the output beside it.
- **Colour shows a part's state, through two tokens of the diagram's own.**
  `lab-rest` is a part at rest and `lab-active` a part working or moving. A
  failed part reads in `destructive`. The timed-out verdict's amber is not
  reused, so either colour can change alone. Each of the two tokens holds 3:1
  contrast on a panel, since a thin outline carries the state.

## The inputs of a function

- **A worker shows every input of its applied code, in the order of the
  code.** An input keeps its place when its source changes. Some connections
  cross for it.
- **An empty input is a hollow ring, and a faint one where the input is
  optional.** The worker's press says the required ones by name.
- **A connection to an input the code no longer has ends in a red cross.** It
  stands below the real inputs with the old name, so the learner can find it.
- **The page shows the connections it last read.** It reads them again when the
  user returns to it, and when a request is refused as outdated.

## The view

- **The canvas pans and zooms as a whiteboard does.** A drag, a scroll or an
  arrow key pans. A pinch, or a scroll with Ctrl or Cmd held, zooms round the
  pointer. Part of the system always stays in the canvas.
- **The lab opens on the whole system, with a worker at least 48 px wide.** A
  worker's marks blur when it is smaller. A system too wide for that opens on
  its inputs, and **Fit** shows it whole, however small.
- **A worker's marks turn into its code from 1.3 times normal size.** The code
  tells workers apart, and the editor is the place to read it.

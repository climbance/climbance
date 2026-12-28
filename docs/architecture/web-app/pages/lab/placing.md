# Placing, copying and removing functions

How the user adds functions to the [canvas](canvas.md), copies them and removes
them.
The [engine's page](../../../api/lab-placing.md) gives what is stored.

- **The Function button places one where the next click on empty canvas
  lands.** A dashed box follows the pointer. Escape, a second press or a click
  on a part cancels.
- **Enter or Space on the button places one at once**, in the free spot nearest
  to the middle of the view. A key names no place on the canvas.
- **A new connection let go over empty canvas opens a menu of what to place
  there.** The menu holds functions alone today. No row is chosen in
  advance, since a connection does not say what should come next.
- **Escape or a click elsewhere closes the menu**, and the connection
  disappears.
- **A new connection let go within 32 units of its start opens no menu**, so a
  small slip asks nothing.
- **An existing connection whose end is let go there is deleted**, and opens no
  menu.
- **The panel opens on the new function with its name selected**, ready to be
  typed over. The rename is a change of its own in the undo list.
- **An untouched function shows no +**: its code is still the engine's, and
  nothing is connected to its input. A dropped connection then has one place to
  go.
- **A function shows once the account has stored it.** Edits, renames and
  connections are saved under its id, which the account has to know first.

## Inserting a function

`web/src/lab/inserting.ts` finds the connection under a function.

- **A function let go on a connection goes between its two parts.** The Function
  button inserts a new one by a click. A function dragged there has to have no
  connection yet.
- **The middle of the function decides, wherever the pointer holds it.** The
  function stands on the grid, so the middle counts from a little more than half
  a step away.
- **The connection is highlighted whole, and the hint names both parts.**
  Connections from one source can share their first stretch.
- **A dragged function takes the connection at its first empty required input**,
  or else at its first optional one. One without inputs is only moved, and the
  hint says so.
- **A selection inserts nothing**, and neither does a function that has a
  connection. Such a drop only moves them.
- **An orange or red connection takes no function**, since the applied code
  lacks its input.
- **One undo brings the old connection back.** It removes a new function, and
  returns a dragged one to its place.
- **A connection another device changed since takes no function.** The strip
  says why, and a dragged function returns to its place.

## Copying functions

`web/src/lab/copying.ts` places the copies.

- **⌘D, or Ctrl+D, shows faint copies at the pointer, and a click places
  them.** Escape or a click on a part cancels.
- **With no pointer over the canvas, the copies are placed at once**, in the
  free spot nearest to the originals. `web/src/lab/spots.ts` finds a spot that
  covers no part and no line.
- **The key copies the functions selected with Shift.** With nothing selected,
  it copies the function that has the focus, or the one the panel shows.
- **The key works where Delete does**, on the canvas and on the panel's heading.
  The page takes the key there also with nothing to copy, since the browser
  would add a bookmark. The editor keeps the key.
- **The lab's inputs and the Answer are left out.** The strip says so where
  nothing else was selected.
- **A copy has the draft as typed**, so the page saves the draft first. A
  function with two versions of its draft has to have one chosen before.
- **Several copies keep the arrangement of the originals and become the
  selection.** One copy opens in the panel with its name selected.
- **One copy let go on a connection is
  [inserted](#inserting-a-function)**, also where the original is connected.
- **One undo removes all the copies of a click.**

## Removing functions

- **Delete removes the functions selected with Shift.** With nothing selected,
  it removes the function that has the focus, or the one the panel shows.
- **Backspace does the same**, since the delete key of a Mac sends it.
- **The key works on the canvas and on the panel's heading.** A click on a
  function moves the focus to that heading. The editor and the text fields keep
  the key for text.
- **The canvas takes the focus after a removal**, so the undo key works at once.
- **The connections of a function go with it, and its neighbours are not
  joined.** A function could otherwise receive a value its code does not expect.
- **The lab's inputs and the Answer stay**, also in a selection. The strip says
  so where nothing else was selected.
- **A function leaves the canvas at once, also while it works.** The request
  finishes with the system it started with, and its answer shows.

## Undo and redo

- **Undo of a placement removes the function and its connections, and Redo
  brings back both.** Redo also brings back the code typed since.
- **Undo of a removal brings back every function it took**, with the connections
  between them.
- **A removal first saves what was typed**, since the account keeps the code.
- **A return the engine refuses stays in the list**, with the reason under the
  canvas. Another part can have taken the name.
- **A function removed on another device disappears at the next reread of the
  lab**, and one placed there appears. The panel closes where it showed the
  removed one.

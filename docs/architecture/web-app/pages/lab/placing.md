# Placing and removing functions

How the user adds functions to the [canvas](canvas.md) and removes them.
[Adding and removing a function](../../../api/lab-placing.md) gives what the
engine stores.

- **The Function button places one where the next click on empty canvas
  lands.** A dashed box follows the pointer. Escape, a second press or a click
  on a part cancels.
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

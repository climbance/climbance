# The AI Engineering pages

The section's home at `/ai-engineering`, and a lab at
`/ai-engineering/lab/:labId`, where a user edits a system's workers and sends
requests through it.

- **The home is the [start screen](start.md)**, and has no sidebar.
- **Each lab has its own address**, so two tabs can hold two labs and a reload
  keeps the same one.
- **The toolbar names the lab's scenario, after a link back to the start
  screen.** A lab whose scenario is gone reads "Lab".
- **The `lab` feature decides who reads the two pages.**
  `../../../api/lab.md` gives who they are. Another user reads the not-found
  page, and the main navigation shows that user no AI Engineering entry.
- **The lab fills the window under one toolbar, as a sitting does.** The editor
  needs the width and the height the navigation would take.
  `../shell/README.md` gives the toolbar.
- **The editor waits for the API's answer**, so a user the API refuses never
  sees it.
- **The lab is loaded when first opened**, since its editor is large.

## A request and its traces

The canvas takes most of the page. A strip under it holds the press that sends
a request and the answer. The panel beside it shows the part selected on the
canvas. A phone shows the canvas with its strip, or the panel.

- **The page draws whatever system the API serves**, and knows none by name.
- **The page calls a worker a function**, since every worker is one today.
- **The user edits code and inputs, and moves the parts.** The page has no
  control to add or remove a worker or a connection.
- **An input's edit counts from the next request, and a function's once it is
  [applied](#applying-code).** A request loads the lab as it starts, so a change
  made while the system works leaves that request unchanged.
- **An input is typed as text or as JSON, by its kind.** A question typed with
  quotation marks around it would read as a mistake.
- **The page shows the latest request alone**, since the lab shows the system
  as it stands.
- **The strip keeps one height**, so an answer never moves the system.
- **A hollow dot marks a function whose draft differs from its applied code.**
  The dot appears while the user types, and goes once the draft is applied or
  discarded.
- **The dot on an input marks an edit since the last request that ran.** Before
  the first request, an input is marked once edited, since the history keeps no
  input's first text.
- **A refused system leaves the traces in place**, since it ran no operation.
  The reasons read above the answer. A function at fault turns red, and its
  panel gives its reasons, until other code is applied to it.
- **A block draws the first 20,000 characters of a value, or 200 items**, since
  an output can weigh a megabyte.

## A running request

- **Every open page of a lab shows the same run.** A visible page watches the
  lab's [stream of changes](../../../api/lab-requests.md#the-routes), so a
  request sent on a phone shows on an open laptop. A page turned back to opens
  the stream again and reads the present state.
- **A page whose stream dropped reads the latest request itself** until the
  stream is back: twice a second while a request runs, and every 5 seconds
  otherwise.
- **The strip shows the simulated time since the request started.** It counts
  up between two changes and never past `clock_until`, so the page shows no
  moment the engine has not reached.
- **A function is amber while it works, and fades over 0.6 simulated seconds
  once it returns.** Most functions work for a few milliseconds, which nobody
  would see.
- **A copy of each value travels along its connection.** Its place follows from
  `sent` and `arrives` on the delivery and from the lab's clock, so a page
  opened midway draws the copy partway. The copy is amber while it moves. The
  original stays where it was produced, and is the one that opens.
- **A copy waits at an input until the function starts**, at rest and teal. An
  input's name fades while a copy lies over it.
- **An ended request draws no copy.** The answer has arrived, or never will.
- **Movement is a switch, kept in the browser.** It starts off where the system
  asks for reduced motion. With it off, a copy shows only where it arrives.
- **A function's output shows once it returns, and the answer once it is
  delivered.** The output of the function that gives the answer opens from its
  panel meanwhile.
- **Cancel takes the place of the press that sends**, since a lab runs one
  request at a time. The second press of a double press on Send is ignored,
  because it would land on Cancel.
- **Fast-forward stands beside Cancel**, and speeds up every page of the lab.
  The page draws the latest state it hears, so values may jump.

## Reopening the lab

- **The page opens on the latest request the engine recorded**, over the lab as
  it is now. A reload or another device then shows the same values, answer and
  dots, and no worker runs. The browser stores none of them, since a stored
  copy could disagree with the record.
- **A send whose answer was lost keeps its id for the next send.** The engine
  then answers from the record if the first send ran. An edit in between gives
  the next send an id of its own.
- **A value cut in the record says so under it.** The engine keeps the start of
  a long output, which would otherwise read as the whole.

## Saving an edit

The account holds the lab, and the page saves each edit to it.
`web/src/lab/edits.ts` holds the rules.

- **An edit is saved a second after the typing pauses.** The page also saves
  as the user sends a request, leaves the page or turns to another tab.
- **The browser keeps an edit until the account confirms it.** The edit
  survives a closed tab and a lost connection. It is kept per lab, and a lab
  belongs to one user of the browser.
- **A failed save is tried again every 10 seconds**, and once the connection
  returns.
- **The panel's heading says whether the part is saved**, and a page turned back
  to shows what other devices saved, except in a part with an unsaved edit.
- **Two devices that edit one part leave the choice to the user.** The panel
  shows both versions until the user keeps one. Merging two edits of Python by
  machine could give code neither device held.
- **A request waits for the inputs and the open function to be saved.** It is
  not sent while the save of one fails or its versions wait for a choice. The
  draft of another function holds up no request, since the request does not run
  it.

## Applying code

A function's edits stay in its [draft](../../../api/lab-code.md) until the user
applies them.

- **Apply, ⌘Enter and ⌘S apply the open function.** Ctrl replaces ⌘ elsewhere.
  ⌘S works anywhere in a function's panel, and never opens the browser's dialog.
- **Sending a request applies the open function first.** The page sends nothing
  if that code is refused, since the request would run code the user believes
  replaced. The other drafts stay drafts.
- **A refusal reads under the editor until the draft changes.** The function
  does not turn red, since requests still run its applied code.
- **An apply that finds the lab busy says so there too**, and keeps the draft.
- **The canvas follows the applied code**, so it shows what a request would run.

## Renaming a function

A function's name stands in the panel's heading, and `PartName.tsx` edits it.
[Lab code](../../../api/lab-code.md#the-name-of-a-worker) gives the names it
takes.

- **The pencil beside the name edits it**, and so does a double click on the
  name on the canvas.
- **Enter saves the name, and so does leaving the field.** Escape keeps the old
  name.
- **A refused name stays in the field with its reason**, ready to correct.
- **A rename is undone [on the canvas](canvas.md#undoing-a-change)**, and
  leaves the code as it is.

## Discarding and restoring code

A function's heading offers both. `web/src/lab/CodeActions.tsx` holds them,
beside Apply. Each changes the draft alone.

- **Discard returns the draft to the applied code.** It shows while the function
  has a dot.
- **Versions lists each different code the function ran with**, newest first.
  Choosing one puts the code in the editor, ready to apply.
- **Undo stands in Discard's place after either**, until the user types or opens
  another part. No confirmation is asked, since the step can be taken back.
- **The editor takes the new code as one change**, so its own undo reverses it.
- **An input offers neither.** The history keeps an input's value and not the
  text as typed.

## The canvas

[The canvas](canvas.md) gives where the parts stand, how the system is drawn
and how the view moves.

## Opening a part

A press on a part of the diagram opens the part in the panel.
`web/src/lab/part.ts` lists the parts and the area each press takes.

- **The lab opens with no part selected.**
- **A worker opens its code to edit, over what it did in the latest request.**
  An error reads first, then its [model calls](model-calls.md), then the inputs.
  The code that ran is offered only while the editor holds other code.
- **Every worker's editor stays mounted**, so another selection keeps the undo
  history.
- **An input opens for editing, and any other value opens to read.** A send
  with an unreadable input opens that input.
- **Each part is a button over the canvas**, since a canvas offers nothing to a
  keyboard or a screen reader. The buttons stand in the order a request reaches
  the parts. A part that takes the keyboard's focus is panned into view.
- **An opened part takes the focus, and Escape returns it** to the button on
  the canvas. The editor keeps the Tab key for indenting, so Escape is the
  keyboard's way out.
- **A click beside the parts clears the selection**, as on a whiteboard, and so
  does Escape on the canvas. A drag keeps the selection.
- **A press becomes a drag after 4 px with a mouse and 10 px with a finger.**
  The canvas captures the pointer only then, since a captured pointer's click
  never reaches the button.

## The import boundary

- **`web/src/lab/` imports no Algorithms sitting and no Knowledge module.** A
  lint rule in `web/.oxlintrc.json` refuses both. The lab shares the API
  client, the workspace's frame and `CodeEditor`.
- **The rule lists the names the lab may import from `@climb/core`.** The
  shared core has one entry point, which exports the scheduling rules beside
  the labels. A new shared name is added to the list.

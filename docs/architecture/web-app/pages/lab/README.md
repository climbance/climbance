# The AI Engineering pages

The section's home at `/ai-engineering`, and the lab at `/ai-engineering/lab`,
where a user edits a system's workers and sends requests through it.

- **The home holds one press, which opens the lab.** The home stands between
  the app's root and the lab, since the lab's symbol leads to the root. A root
  opening the lab itself would leave the user no way out of the lab.
- **The home reads in the page frame with no sidebar**, since the section has
  no other page to list.
- **The `lab` feature decides who reads the two pages.**
  `../../../api/lab.md` gives who they are. Another user reads the not-found
  page, and the main navigation shows that user no AI Engineering entry.
- **The lab fills the window under one toolbar, as a sitting does.** The editor
  needs the width and the height the navigation would take.
  `../shell/README.md` gives the toolbar.
- **The editor waits for the API's answer**, so a user the API refuses never
  sees it.
- **The draft is kept in the browser tab's session storage.** It holds each
  worker's code and each input's text. It survives a reload and a visit to
  another page, and ends with the tab. The first visit opens on the starter
  system. A draft of an earlier starter is dropped, since two systems can share
  a worker's name alone.
- **The lab is loaded when first opened**, since the editor is a large part of
  the bundle.

## A request and its traces

The canvas takes most of the page. The panel beside it has two tabs: Workers,
with a tab per worker, and Request. A phone shows the canvas or one of the
panel's tabs at a time. A send opens Request, where the results read.

- **The page draws whatever system the API serves.** It reads the workers, the
  inputs and the traces from the data, and knows no system by name.
- **The user edits code and inputs alone.** The page has no control to add or
  remove a worker or a connection.
- **An edit applies from the next request.** A request carries the whole
  system, so an edit made while the system works leaves that request unchanged.
- **An input is typed as text where its sample is text, and as JSON
  otherwise.** A question typed with quotation marks around it would read as a
  mistake.
- **The latest request reads beside the one before it.** Each operation is
  tagged where its code, its inputs or its output changed. A changed input is
  tagged too, since another question could otherwise read as the effect of an
  edit. A part that stayed the same reads once.
- **A refused system leaves the traces in place.** The reason reads above
  them. A refused request ran no operation to compare.
- **The traces end with the page.** A reload keeps the draft and loses them,
  since nothing stores a request yet.
- **A block draws the first 20,000 characters of a value, or 200 items.** An
  output can weigh a megabyte, which would hold up the page.

## The diagram

The system is drawn on a canvas, with its names in HTML over it.
`web/src/lab/layout.ts` places the parts and `web/src/lab/parts.ts` draws them.

- **Parts stand from left to right by what each receives from.** The system's
  inputs stand first. A worker stands one column past its last source, and a
  place named Answer stands last. The page computes the places, since a system
  stores none.
- **A connection never crosses a part or a name.** It curves only in the gap
  between two columns. A connection that skips a column passes it in a lane
  kept free, which the connections from one source share.
- **A value rests where it was produced.** An input's value is the one typed
  now, and a worker's is its output in the latest request. The output worker's
  value rests at the Answer place alone, so it is drawn once.
- **A failed worker shows no value.** Its trace holds a null output, which
  would read as a returned null.
- **An item's shape shows the structure of its actual value**: text, a record,
  a list, a number or anything else. A worker returning text where a number was
  expected then shows a page. A declared type is not read, since types are
  optional and can be wrong.
- **A worker highlights no line of its code.** A trace has no field for the
  line that ran or failed.
- **A done worker looks like an idle one.** The output beside the worker shows
  the difference.
- **The canvas pans and zooms as a whiteboard does.** A drag, a scroll or an
  arrow key pans. A pinch, or a scroll with Ctrl or Cmd held, zooms round the
  pointer. Part of the system always stays in the canvas.
- **The lab opens on the whole system, with a worker at least 48 px wide.** A
  worker's marks blur when it is smaller. A system too wide for that opens on
  its inputs, and **Fit** shows it whole, however small.
- **A worker's marks turn into its code from 1.3 times normal size.** The code
  tells workers apart, and the editor is the place to read it.
- **No part can be dragged**, since a system stores no positions.
- **Colour shows a part's state, through two tokens of the diagram's own.**
  `lab-rest` is a part at rest and `lab-active` a part working or moving. A
  failed part reads in `destructive`. The timed-out verdict's amber is not
  reused, so either colour can change alone. Each of the two tokens holds 3:1
  contrast on a panel, since a thin outline carries the state.

**Planned:** a part opens from the canvas.

## The import boundary

- **`web/src/lab/` imports no Algorithms sitting and no Knowledge module.** A
  lint rule in `web/.oxlintrc.json` refuses both. The lab shares the API
  client, the workspace's frame and `CodeEditor`.
- **The rule lists the names the lab may import from `@climb/core`.** The
  shared core has one entry point, which exports the scheduling rules beside
  the labels. A new shared name is added to the list.

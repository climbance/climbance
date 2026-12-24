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

The workers stand beside the request, one tab per worker. A phone shows one of
the two panes at a time.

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

## Planned: the diagram

The lab draws its system as a diagram. `web/src/lab/parts.ts` draws each part
on a canvas, and no page shows the parts yet.

- **An item's shape shows the structure of its actual value**: text, a record,
  a list, a number or anything else. A worker returning text where a number was
  expected then shows a page. A declared type is not read, since types are
  optional and can be wrong.
- **A worker highlights no line of its code.** A trace has no field for the
  line that ran or failed.
- **A done worker looks like an idle one.** The output beside the worker shows
  the difference.
- **Colour shows a part's state, through two tokens of the diagram's own.**
  `lab-rest` is a part at rest and `lab-active` a part working or moving. A
  failed part reads in `destructive`. The timed-out verdict's amber is not
  reused, so either colour can change alone. Each of the two tokens holds 3:1
  contrast on a panel, since a thin outline carries the state.

## The import boundary

- **`web/src/lab/` imports no Algorithms sitting and no Knowledge module.** A
  lint rule in `web/.oxlintrc.json` refuses both. The lab shares the API
  client, the workspace's frame and `CodeEditor`.
- **The rule lists the names the lab may import from `@climb/core`.** The
  shared core has one entry point, which exports the scheduling rules beside
  the labels. A new shared name is added to the list.

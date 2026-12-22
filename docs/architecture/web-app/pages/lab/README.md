# The AI Engineering pages

The section's home at `/ai-engineering`, and the lab at `/ai-engineering/lab`,
where a user edits Python. The lab runs no code yet.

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
- **The draft is kept in the browser tab's session storage.** It survives a
  reload and a visit to another page, and ends with the tab. The first visit
  opens on the starter code.
- **The lab is loaded when first opened**, since the editor is a large part of
  the bundle.

## The import boundary

- **`web/src/lab/` imports no Algorithms sitting and no Knowledge module.** A
  lint rule in `web/.oxlintrc.json` refuses both. The lab shares the API
  client, the workspace's frame and `CodeEditor`.
- **The rule lists the names the lab may import from `@climb/core`.** The
  shared core has one entry point, which exports the scheduling rules beside
  the labels. A new shared name is added to the list.

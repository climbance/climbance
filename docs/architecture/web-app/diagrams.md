# Diagrams and tables

How a diagram and a markdown table in authored prose read on both clients.
`design-system.md` gives the tokens they are drawn in.

- **A diagram keeps its lines whole and scrolls sideways.** A detail's diagram
  and a fence naming `text` or no language may be drawn in characters, and
  wrapping would break the drawing. A program's output is fenced `output`, so
  its long lines wrap as code does. A detail's diagram that is one markdown
  table alone reads as a table, since a phone shows a third of a drawn
  table's columns at a time.
- **A Mermaid diagram reads as the drawing the seed made, in the page's
  scheme**, scaled to the reading width and never wider than drawn, as
  `../content-repo/modules.md` `## Diagrams` gives. A source with no drawing
  reads as its text, since drawing on the device takes a second or more.
- **A markdown table reads as a grid where its columns fit the reading width,
  and as one block per row where they do not**, on both clients. A block
  opens on the row's first cell, which usually names the row, and gives every
  other cell under its header. A squeezed grid wraps each cell to a few words
  a line, and a grid scrolled sideways hides its last columns.
- **`packages/core` decides a table's shape** from its cells' lengths and a
  column count each client measures, so a table reads the same on the phone
  and in a narrow window.

# Shared editor

`packages/editor` holds the CodeMirror setup for editing Python. The web app
builds its editor from the package.

- **The package fixes how Python is edited: highlighting, indentation and
  paired brackets.** The web app adds its own keymap and its own look.
- **The editor proposes no name from the standard library.**
  `../flows/drill-loop.md` gives the reason.
- **The web app imports the narrowing too, at phone width alone.** The
  narrowing wraps a long line under its own indent. Without it, a line wider
  than the editor scrolls the whole editor sideways and carries every other
  line out of view. The web switches it on and off as the window crosses
  40rem.

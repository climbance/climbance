# An AI task's sitting

A wireframe of the task's page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /ai-tasks/0c31c501, after a hidden grading ---------------------------+
| Climbance    [ Practice ]  Problems  Cards  Knowledge           ☀  ≡   |
+------------------------------------------------------------------------+
| < AI tasks                                                             |
| Mallowwake is a fictional tidal town ...                               |
| recall at 5 . bar 0.89 . 254 documents . 62 visible cases . 245 hidden |
+-----------------------------------+------------------------------------+
| . Define index(documents, seed)   | +--------------------------------+ |
|   and retrieve(query, k).         | | import gateway                 | |
| . import gateway reaches the      | |                                | |
|   models: embed, rerank.          | | def index(documents, seed):    | |
|                                   | |     ...  the editor            | |
| Slice       Hidden  Floor  Yours  | +--------------------------------+ |
| distractor  31      0.94   0.97   | [ Run the visible set ]            |
| identifier  64      0.79   0.81   | ( Grade on the hidden set )        |
| paraphrase  33      0.58   0.70   | ( End the sitting )                |
| split       54      0.82   0.61 ! | 2 hidden gradings are left.        |
| typical     63      0.87   0.95   | Hidden set: 0.84, not passed.      |
|                                   |   Under the floor: split.          |
|                                   | Did not earn its place: rerank.    |
| > The visible cases (62)          | Your gradings (2)                  |
| > The documents (254)             | | Hidden set: 0.84 ...           | |
|                                   | | Visible set: 0.92 ...          | |
|                                   | |   > 5 visible cases missed     | |
+-----------------------------------+------------------------------------+
```

- `!` marks a slice under its floor, drawn in the destructive colour.
- Once the sitting ends, a panel under the slice table reads the reference
  component's hidden score and each slice's, and the presses give way to a
  line saying the sitting has ended.

# An AI task's sitting

A wireframe of the task's page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /ai-engineering/tasks/0c31c501 -------------------------------------------------+
| Climbance    [ AI Engineering ]  Algorithms  Knowledge                   ☀  ≡    |
+----------------------------------------------------------------------------------+
| < AI tasks    Build a retriever                                                  |
+-----------------------------------------+----------------------------------------+
| Task brief                              | Python editor                          |
| Recall at 5 · bar 0.89                  | 1  import gateway                      |
| 254 documents · 62 visible · 245 hidden | 2                                      |
|                                         |                                        |
| Mallowwake is a fictional tidal town    | 4  def index(documents, seed):         |
| of five inhabited islands.              | 5      ...                             |
|                                         |                                        |
| Interface                               | 8  def retrieve(query, k):             |
|   index(documents, seed)                | 9      return []                       |
|   retrieve(query, k)                    |                                        |
|                                         |                                        |
| Keep rerank, or not                     | [ Run the visible set ]                |
|   (•) Keep rerank                       | ( Grade on the hidden set )            |
|   ( ) None: remove rerank               | ( End the sitting )                    |
|   Enter predicted scores and costs      | 2 hidden gradings left                 |
|                                         |                                        |
| Slice          Hidden  Floor  Yours     | Latest grading                         |
|   distractor       31   0.94   0.97     |   Hidden set: 0.84                     |
|   split            54   0.82   0.61 !   |   Under the floor: split               |
| > Visible cases (62)                    |   Did not earn its place: rerank       |
| > Documents (254)                       |   > Grade history                      |
+-----------------------------------------+----------------------------------------+
```

- The workspace header uses a short task title. The scenario appears
  in the brief beside the editor.
- `!` marks a slice under its floor, drawn in the destructive colour.
- Once the sitting ends, a panel under the slice table reads the reference
  component's hidden score and each slice's, and the presses give way to a
  line saying the sitting has ended.

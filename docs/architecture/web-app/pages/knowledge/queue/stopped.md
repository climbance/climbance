# A stopped queue

A wireframe of the page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /knowledge/queue?mode=next -------------------------------------------+
| Climbance    AI Engineering  Algorithms  [ Knowledge ]         ☀  ≡    |
+------------------------------------------------------------------------+
| Next, stopped                                                          |
| 9 answered . 7 correct                                                 |
|                                                                        |
| +--------------------------------------------------------+             |
| | What does `x is y` compare?                  correct   |             |
| | Why does a default list keep its items?      partial   |             |
| | ...                                                    |             |
| +--------------------------------------------------------+             |
|                                                                        |
|              [ Back to Knowledge ]   ( Continue again )                |
+------------------------------------------------------------------------+
```

- Stop stores the stint, and the summary lists every answer of the queue.
- A queue that ends with no answer shows no score line. A percentage over no
  answer would read as every answer wrong.
- An exam's summary names whether it passed, and a certification exam names
  the certification it was for.

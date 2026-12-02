# A queue, asking

A wireframe of the page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /knowledge/queue?mode=next -------------------------------------------+
| Climbance    AI Engineering  Algorithms  [ Knowledge ]         ☀  ≡    |
+------------------------------------------------------------------------+
| Next                                          3 answered ( Stop )      |
| Python . Core . Names                         new                      |
|                                                                        |
| What does `x is y` compare?                                            |
|                                                                        |
|   1  ( the values )                                                    |
|   2  ( the identities )                                                |
|   3  ( the types )                                                     |
|   4  ( the hashes )                                                    |
|                                                                        |
| [ ] I'm guessing                                [ Submit ]             |
+------------------------------------------------------------------------+
```

- The queue carries no way back, since a press on Stop leaves the queue. The
  navigation still reads, and leaving through it stops the queue too.
- The bar names the queue's mode, the answers given and Stop. The line under
  it names the question's group and its state: new, due, weak or early.
- A digit picks an option, and Enter submits. A `short` question reads a text
  field in place of the options.
- The exam reads the same page with its question count in the bar, and no
  verdict until its end.

## The drill forms

The `ai-eng` module's drill items run on the same page.
`../../../../content-repo/ai-drills.md` gives each format, its key and its
rating. A spot-the-flaw item reads its lines in place of the options.

```
+- /knowledge/queue?mode=next -------------------------------------------+
| Next                                          3 answered ( Stop )      |
| AI Engineering . Evals . Graders              new                      |
|                                                                        |
| The grader below scores a reply. Is it correct?                        |
|                                                                        |
|  1  def grade(reply, expected):                                        |
|  2      return expected in reply                                       |
|                                                                        |
| ( Correct )   Or tap the first line that is wrong.                     |
| [ ] I'm guessing                                [ Submit ]             |
+------------------------------------------------------------------------+
```

- **Spot the flaw in code**, a `judge` item, shows the artefact's numbered
  lines. Correct calls the lines clean, and a tap picks the first wrong line.
  Once answered, the flawed span is marked, its clean lines read under it,
  and the verdict reads the witness: the input, what the clean lines gave and
  what the flawed ones gave.
- **Spot the flaw in a prompt** is a `judge` item whose lines are a prompt,
  answered as on code. Once answered, the witness reads the stored model
  answers in place of a run, with each model's counts under them, as `## A
  model-dependent key` in `ai-drills.md` gives.
- **Read a trace**, a `trace` item, shows the run's numbered steps: each a
  message, or a call with its result under it. A tap picks the first wrong
  step. Once answered, step `k` is marked, the corrected run reads from `k` on,
  and the verdict names each run's end state.
- **Estimate**, an `estimate` item, shows the texts sent and received and each
  stated value, then a field taking a number in the item's unit. Once
  answered, the verdict reads the key within its factor, then the working.
- **Pick the metric**, a `metric` item, shows the goal in its prompt, a table
  of the cases with each system's output, and the candidates as options. A
  digit or a press picks one, as on a `choice` question. Once answered, the
  verdict reads each candidate's two scores and the system it put first, then
  the goal's ranking.
- A choose-the-fix item is a `choice` question, drawn as the wireframe above
  draws one.
- I'm guessing reads under every form but an open question, and a typed
  reply ending in `?` is a guess too.

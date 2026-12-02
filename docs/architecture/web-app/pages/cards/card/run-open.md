# A card, once a run is open

A wireframe of the page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /algorithms/cards/binary-search, a run open --------------------------+
| Climbance    AI Engineering  [ Algorithms ]  Knowledge         ☀  ≡    |
+------------------------------------------------------------------------+
| < Cards                                                                |
| Binary search                                                          |
| binary-search . studying since 3 days ago                              |
|                                                                        |
| +--------------------------------------------------------+             |
| |  2/5     1/5      1    [ Recall a form ] [ Next rung: |             |
| |  rungs   forms    probes   Ship within days ]          |             |
| +--------------------------------------------------------+             |
| Judge Binary search                                                    |
| Fill Binary search                                                     |
|                                                                        |
| ( When to reach for it )( The brief )( Ladder )( Recall )( Probes )    |
|                                                                        |
| v Ladder                              2 of 5 solved                    |
|    [x] Smallest feasible speed                       required          |
|    [x] Split the array                               required          |
|    [ ] Ship within days                              optional          |
|                                                                        |
| v Recall                                                               |
|    Lower bound                  2 days ago . passed . no hint taken    |
|    Upper bound                                    never recalled       |
|                                                                        |
| v Probes           drawn at the start, never from the ladder           |
|    Kth smallest pair distance                    not attempted         |
|                                                                        |
| v Templates                       the trigger and the form, as above   |
+------------------------------------------------------------------------+
```

- The same card, with three views the run makes readable: the ladder's
  progress, the recall state of each template, and the probes the start drew.
- The three read as counts in one panel at the top, and each has its own
  section below. The panel says how far the run has got without the reader
  scrolling to the sections.
- The panel carries the run's two acts as presses: the recall trainer, and the
  next rung. The next rung is the first unsolved required rung, else the first
  unsolved one, and its press opens that problem from the card. Once every rung
  is solved, the press is absent.
- Every one of the three is a fold rather than a stored verdict, so a corpus
  that moved under the card re-derives them.
- The probes sit apart from the ladder, since a probe is never drawn from it.
  An attempted probe stays linked, so a user who failed it can solve it later.
- The judging and filling links stay below the panel once a run is open.

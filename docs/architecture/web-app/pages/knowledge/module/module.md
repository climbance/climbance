# A module

A wireframe of the page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /knowledge/modules/py ------------------------------------------------+
| Climbance    Practice  Problems  Cards  [ Knowledge ]           ☀  ≡   |
+------------------------------------------------------------------------+
| < Knowledge                                                            |
| Python                                                                 |
| 4 topics . 12 due . active     ( Start ) ( Focus here ) ( Pause )      |
|                                                                        |
| Foundation 18/20   Associate 9/24   Professional 0/30   Expert 0/12    |
|                                                                        |
| Core  4 subtopics                     ( Start ) ( Focus ) ( Place )    |
| +--------------------------------------------------------+             |
| |                  L0        L1        L2        L3      |             |
| | Names            covered   open      locked    locked  |             |
| | Types            covered   covered   open      locked  |             |
| | Mutability       open      locked    locked    -       |             |
| | Descriptors      .         .         .         .       |             |
| |   Not yet open                                         |             |
| +--------------------------------------------------------+             |
|                                                                        |
| Functions  2 subtopics                        ( Start ) ( Focus )      |
| +--------------------------------------------------------+             |
| | ...                                                    |             |
| +--------------------------------------------------------+             |
|                                                                        |
| > Optional topics                                                      |
+------------------------------------------------------------------------+
```

- The line under the title counts the topics and the reviews due, and names
  the module's status. The status press reads Pause on an active module, and
  Resume and Archive on a paused one.
- The counts per level are the phone's Stats line. Each level shows passed
  core questions over all core questions at that level.
- Each topic is a section with its heading and a panel of its subtopics. A
  cell is one group, and `-` is a group holding no questions.
- Place beside a topic's heading starts the topic's placement. A topic whose
  subtopics a placement ended has no Place press.
- A mapped subtopic, Descriptors here, reads Not yet open under its name, and
  each of its cells reads `·`. Its name and its cells are not pressable, and
  its row has no Focus press.
- A press on a core cell opens the start sheet on that group: the subtopic at
  the cell's level. A locked cell opens it too, since locks do not apply to
  the filtered queue. Start beside the module or a topic opens the sheet on
  that scope at every level.
- A core subtopic's name opens the start sheet at every level. A
  Focus press on the subtopic's row aims the focus at it, and the Focus press
  beside a topic's heading aims at the topic.
- The Optional topics section starts collapsed after the core. Each optional
  topic shows its own progress by level and offers Start and Focus. A
  learner can also start or focus a written subtopic.

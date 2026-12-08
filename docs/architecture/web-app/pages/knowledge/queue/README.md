# A queue

The queue serves one question at a time.
`../../../../core-package/knowledge/queues.md` gives the queues.

## The path and a reload

- **Continue opens `/knowledge/queue`.** Review uses `?mode=review`.
- **Module study opens `/knowledge/:module/study`.** The sidebar marks the
  module. The topic and subtopic actions add `?topic=` and `&sub=` to the
  same path. Question kind and review filters also apply within that scope.
- **A reload starts a queue of the same mode again**, a filtered queue on the
  choices its URL carries. The answers given before the reload are in the
  log already, so the next pick reads them. The web then holds one reload
  rule for its three queues.
- **A filtered queue's URL is a link to that drill.** It writes no record,
  so the choices reach no other device.
- **A choice naming content the store no longer holds falls back to the nearest
  valid scope.** An unknown topic keeps the module. An unknown subtopic
  keeps the topic. An unknown module shows the missing-page screen.
- **A reload loses the count and the score of the queue it ended.**

## Answering

- **The queue serves one question at a time, and the page asks for one act at
  a time.** A queue's question screen is a practice screen, as
  `../../../design-system.md` gives. Its bar names the queue's scope, what is
  left today with no zero count, and Stop studying. A question in a learning
  step counts as coming back soon, since a learner does not know the step.
- **The line above the question names its topic and subtopic, and in a queue
  its state.** An unseen question reads New. The question's kind is left out,
  since the question itself shows what it asks.
- **The question is the screen's largest text.** Its options are numbered for
  the keys that pick them, and the line under them names the keys.
- **An answered question shows its feedback in place of its options**, and
  offers Next. A test's missed review reads the same feedback.
- **The feedback lists every option with its own explanation under it.** The
  learner's wrong pick has the wrong verdict's border and reads Your answer.
  The key has the passed verdict's border and reads Correct. The answer is
  stated once, by those two borders.
- **The mark sits beside the option's first line, and the explanation runs
  under it at the tile's full width.** On a phone a mark beside the whole
  tile squeezed the explanation into a narrow column.
- **Under a wrong pick, the mistake behind it names the misconception the
  option embodies.** The learner can check the belief against their own
  reasoning.
- **How it works, then the other misconceptions, follow the options.** A
  pitfall already shown as the mistake behind the pick is left out, and the
  section is left out when nothing remains.
- **The lesson teaching the question closes the feedback, as a panel** with
  its subtopic, its minutes and Read the lesson.
- **An open question reveals its key on a press.** The user then ticks the
  points recalled, the traps fallen into, and whether they said anything else
  wrong. `../../../../content-repo/questions.md` gives the grade the ticks
  make.
- **A keyboard answers the queue and a test.** A digit picks an option, and
  Enter submits or moves to the next question. A reader at a keyboard answers
  faster than by pointer.
- **A typed reply ending in `?` counts as a guess**, as
  `../../../../content-repo/questions.md` gives.

## Stopping and summary

- **Stop studying ends the queue and stores its stint**, and the page reads a
  summary of the answers given, a normal page with the sidebar again.
  Leaving the queue through the navigation stops it the same way. A closed
  tab stores no stint, and the answers given stay. The summary omits the
  score when there are zero answers.

## Lessons inside the queue

- **The feedback links the lessons teaching the question, and names each one
  already read.** A reader then knows before opening a lesson whether it is
  new. A lesson is marked read only on the lesson itself, since a mark given
  from a link records a reading that never happened.
- **A lesson the queue offers is a stop in the queue**: the lesson's title,
  its reading time, why it is offered, and Read and Later as its presses.
  The reading time lets the reader choose between Read and Later before
  opening the lesson. Read opens the lesson over the running queue, with its
  minutes, Mark read and its links to other lessons. Closing the lesson
  returns to the queue, and so does Mark read.
- **Reading a lesson ends no queue.** The lesson opens in a dialog over the
  queue. A lesson an answer's feedback links to opens the same way, so a
  reader never loses a running queue to a link.

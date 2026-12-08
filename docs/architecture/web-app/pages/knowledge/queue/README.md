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
  a time.** The header shows the queue mode, answer count and Stop. The
  question names its group and state. An answered question shows the verdict
  and explanation, marks the correct option after a wrong choice, and offers
  Next.
- **A wrong choice the user picked names the misconception it embodies**, in
  the verdict. The misconception is the belief that leads to the choice, so
  the user can check it against their own reasoning without opening the
  detail.
- **An answered question offers its detail on a press**: how it works, the
  example, the pitfalls, the version notes and the diagram, each where the
  question carries one.
- **An open question reveals its key on a press.** The user then ticks the
  points recalled, the traps fallen into, and whether they said anything else
  wrong. `../../../../content-repo/questions.md` gives the grade the ticks
  make.
- **A keyboard answers the queue.** A digit picks an option, and Enter submits
  or moves to the next question. A reader at a keyboard answers faster than
  by pointer.
- **A typed reply ending in `?` counts as a guess**, as
  `../../../../content-repo/questions.md` gives.

## Stopping and summary

- **Stop ends the queue and stores its stint**, and the page reads a summary
  of the answers given. Leaving the queue through the navigation stops it the
  same way. A closed tab stores no stint, and the answers given stay.
  The summary omits the score when there are zero answers. An exam shows
  its score in the summary.

## Lessons inside the queue

- **The detail links the lessons teaching the question, and names each one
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
  queue. A lesson an answer's detail links to opens the same way, so a
  reader never loses a running queue to a link.

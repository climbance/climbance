# Fundamentals

The page at `/knowledge`, the Fundamentals overview, and the phone's Home
screen. It takes the Algorithms overview's skeleton: the page header, the hero,
the list of modules, and a right column that a narrow window reads last.

## The hero

- **The hero names what Continue's queue serves first.** `studyNext` in
  `packages/core` starts the queue Continue starts, at the same moment, and
  reads its first item. The hero and the queue page cannot disagree, since
  one function reads both.
- **The hero is read once, when the device's copy is ready.** Until then it
  holds its space, laid out and unseen. It does not change while the page
  stays open.
- The label reads Start here, and the press Start studying, while the log
  holds no answer and no lesson mark. Afterwards they read Study next and
  Continue studying.
- Reviews first: "Review 3 questions", counting the weak and the due
  questions together, and the press Start the review. The note adds the
  module and subtopic the new questions start in, when new questions are
  left today.
- A lesson first: the subtopic's name, and a note giving the lesson's minutes
  and the new questions after it.
- A new question first: the module and topic on a first visit, otherwise the
  subtopic and the new questions left today in its module.
- A baseline test first: the module and topic, and a note giving the test's
  question count and that its answers show at the end.
- A delayed test first: "Delayed test: <topic>", the day of the baseline test
  as "10 Nov", and the press Take the test.
- A learning step due within 20 minutes, with nothing else ready: the same
  title as reviews, and a note saying the questions return within 20 minutes.
- **An empty queue reads Done for today**, with the next review's time. A
  review due today reads in minutes or hours, since a learning step returns
  within minutes. When the daily limit alone empties the queue, an outlined
  press adds five new questions for today and opens the queue.
- The release offers no placement, so no hero names one.
  `placementNext` in `packages/core` decides it.

## The modules

- **The released modules read as rows, started ones first.** Each part keeps
  the shared module order: AI Engineering, System Design, Algorithms, Python.
  `../../../../core-package/knowledge/queues.md` gives why one order holds on
  every device.
- A module is started once the learner answered one of its questions or read
  one of its lessons.
- A started row reads "Next: <subtopic>", the group Continue starts the
  module's new questions in, with the progress bar, the passed share, and the
  count due when one is due.
- A row for a module not started names its first three topics and how many
  more, on one line cut with an ellipsis, and its question count. No module
  carries a description field, so the topics say what it covers.
- A module left out of daily study reads the neutral Tag paused.

## The right column

- **Before the first answer it reads How it works:** Answer, Read and Review,
  each line checked against the queue's rules.
- **Afterwards it reads Your progress:** questions passed with the bar, then
  Due today and New left today. In the done state the two rows read Answered
  today and Next review.
- **Every count on the page covers the modules included in daily study.** A
  paused module's row still shows its own progress.
- New questions left are never more than the unseen questions in open
  groups, so the count promises nothing a queue cannot serve.

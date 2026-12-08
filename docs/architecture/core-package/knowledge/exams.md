# Exams

A level exam is a fixed sample of one module's questions at one level, asked
with no feedback until the end. The learner's pages call it a test. It earns
nothing, and no rule reads its stint.

- **A level exam samples one module's open groups at one level.** The sample
  is drawn uniformly at the exam's start, at the size the user chose. A level
  holding fewer questions than the size is asked whole.
- **The start offers the preset sizes the open questions fill, and always
  all of them.** The presets are 10, 20 and 40. A preset as large as the
  open questions is left out, since All asks the same set.
- **The size chosen is the `exam_size` setting**, as `queues.md` gives under
  Settings, so the next start offers it first. A stored size no longer
  offered opens on the largest offer under it.
- **A paused module can be chosen for an exam**, as `queues.md` gives under
  Module status. The user names the module, so its status does not hide it.
- **An exam gives no feedback until its end.** The results then show the
  score, the score by topic weakest first, and each missed answer beside its
  key.
- **A skip counts as missed in the score and the review, and is stored as a
  wrong answer.** A skip is the learner saying they do not know, as a
  correct guess already counts as not held. The question then comes back in
  the reviews.
- **A question left unanswered when the exam ends early is counted apart
  from the skips, and is stored as nothing.** The score and the review
  count it missed, and the schedule does not hear of it. Storing it would
  schedule a failure for every question an early end left behind.
- **Each exam answer is stored as an answer, and the exam as a stint.** The
  answers are stored together at the exam's end, at one moment. They carry no
  measure, so the schedule reads each one as a queue's answer. An answer to a
  question never answered before counts toward today's new questions.
- **An exam ended with nothing answered or skipped stores nothing.** Its stint
  counts the answers stored, not the questions asked.
- **The results live in the page alone.** A stored answer holds whether it
  was right and not the option picked, so leaving the page loses the review.
- **A level exam's stint names its level, and no module and no topic.** No
  rule reads the stint, and the export carries it.
- **`exam.ts` also runs the two tests.** A baseline test and a delayed test
  are each an exam plan with their own sample, as `baseline-tests.md` gives.
  Their answers carry a measure, so their results promise no review.

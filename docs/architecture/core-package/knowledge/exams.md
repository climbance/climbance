# Exams

A level exam is a fixed sample of one module's questions at one level, asked
with no feedback until the end. It is practice: it earns nothing, and no rule
reads its stint.

- **A level exam samples one module's open groups at one level.** The sample
  is drawn uniformly at the exam's start, at the size the user set. A level
  holding fewer questions than the size is asked whole.
- **The size is the `exam_size` setting**, as `queues.md` gives under
  Settings. The exam's page and the settings page write the same setting.
- **A paused module can be chosen for an exam**, as `queues.md` gives under
  Module status. The user names the module, so its status does not hide it.
- **An exam gives no feedback until its end.** The summary then shows the
  score, the score by topic, and each missed answer beside its key.
- **Each exam answer is stored as an answer, and the exam as a stint.** The
  answers are stored together at the exam's end, at one moment. They carry no
  measure, so the schedule reads each one as a queue's answer.
- **An exam stopped early stores the answers given and its stint.** An exam
  stopped with nothing answered stores nothing.
- **A level exam's stint names its level, and no module and no topic.** No
  rule reads the stint, and the export carries it.
- **`exam.ts` also runs the three tests.** A baseline test, a delayed test
  and a placement are each an exam plan with their own sample, as
  `baseline-tests.md` and `placement.md` give.

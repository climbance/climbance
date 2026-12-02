# An exam

The page at `/knowledge/exam` shows the choices for a Foundations or
certification exam, then runs it. The phone shows the choices on Exam and
runs the exam on the quiz screen.

[`level-exam.md`](level-exam.md) draws the page at low fidelity.

- **A Foundations exam opens on the focus's module or the first active module.**
  [Exam defaults](../../../../core-package/knowledge/queues.md#exams)
- **An exam runs on the exam's page**, after its choices: a Foundations
  exam's module and size, or a certification's rule, with `?cert=` naming
  the certification. The sample is drawn at the start and held by the page
  alone, so a reload returns to the choices.
- **A reload of an exam returns to the exam's page**, which opens on the
  focus. An exam's sample is drawn at its start, so a second draw would be a
  different exam.
- **An exam stores its answers together at its end**, as the phone does. An
  exam stopped before its last question is stored as not passed. An exam in a
  closed tab leaves no record.

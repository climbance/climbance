# An exam

The page at `/knowledge/exam` shows the choices for a Foundations or
certification exam, then runs it. The phone shows the choices on Exam and
runs the exam on the quiz screen.

- **A Foundations exam opens on the focus's module or the first active module.**
  [Exam defaults](../../../../core-package/knowledge/queues.md#exams)
- **An exam runs on the exam's page**, after its choices: a Foundations
  exam's module and size, or a certification's rule, with `?cert=` naming
  the certification. The sample is drawn at the start and held by the page
  alone, so a reload returns to the choices.
- **The Foundations exam samples released questions from its module.**
  Its size is the same synced setting as in Settings. A valid changed size
  saves shortly after typing stops, when the exam starts, or on leaving the
  choices. The same value is written once across those events.
- **An exam stores its answers together at its end**, as the phone does. An
  exam stopped before its last question is stored as not passed. An exam in a
  closed tab leaves no record.

# An exam

The page at `/knowledge/:module/exam` shows the choices for a Foundations or
certification exam, then runs it. The phone shows the choices on Exam and
runs the exam on the quiz screen.

- **The module supplies the exam's scope.** The learner chooses a practice
  exam's size. For a certification exam, `?cert=` selects a certification
  in the same module and its rule determines the size.
- The exam draws its questions when it starts. A web reload returns to
  setup. Done returns to the module or its certifications.

- **The Foundations exam samples released questions from its module.**
  Its size is the same synced setting as in Settings. A valid changed size
  saves shortly after typing stops, when the exam starts, or on leaving the
  choices. The same value is written once across those events.
- **An exam stores its answers together at its end**, as the phone does. An
  exam stopped before its last question is stored as not passed. An exam in a
  closed tab leaves no record.

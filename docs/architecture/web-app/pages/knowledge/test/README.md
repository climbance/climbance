# A test

A test is the learner's name for a level exam. It is started from a dialog on
the module page and runs at `/knowledge/:module/exam`.
`../../../../core-package/knowledge/exams.md` gives its rules.

## The start

- **Take a test, on the module page, opens the start dialog.** The dialog
  says what a test is, offers the sizes as a `Choice`, and counts the module's
  open questions under it. Back to the module closes it, and Start the test
  opens the test's page with the size chosen.
- **The test's route without a size opens the module page with the dialog
  open.** A reload of a running test lands there too, since a second draw
  would be a different test.

## The questions

- **A test's question screen is a practice screen**, as
  `../../../design-system.md` gives. The bar names the test and its module,
  the question it is on and a progress bar, and holds End the test.
- **The question reads as the queue's does**, as `../queue/README.md` gives
  under Answering. A test shows no feedback, so its presses are Skip and Next,
  and Finish on the last question.
- **End the test asks first, in an alert dialog.** A test cannot be resumed,
  so the dialog names how many questions are unanswered and count as
  skipped. Keep answering closes it.

## The results

- **The results are a normal page again, with the sidebar.** The title is the
  score, stated once. Review the missed questions is the filled press where
  any were missed, and the way back to the module otherwise.
- **A line under the presses says which misses come back in the reviews.** A
  question left unanswered at an early end does not.
- **By topic lists each topic's share with a bar, weakest first.** Each row
  opens the topic on the module page. The right column counts the correct,
  wrong and skipped answers, and offers another test.
- **The missed review is a practice screen.** Its bar holds Back to results,
  the missed question's place and the score. Each missed question reads as
  the queue's feedback after an answer, with Previous and the next missed
  question as its presses.
- **The results live in the page alone.** Leaving the page loses them, as
  `exams.md` gives.

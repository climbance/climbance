# A level exam

A learner takes a test in one module and reviews the result. The device
runs the test and syncs its records when the test ends.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Learn and review](workflows.md#learn-and-review) | Load published knowledge<br>Change study scope or availability<br>Set study limits<br>Grade a study answer and update review state<br>Take a Foundations practice exam<br>Derive knowledge progress<br>Persist and reconcile study records |

## Taking the test

1. The learner starts a test from a module and chooses a sample size.
   [Test setup](../web-app/pages/knowledge/test/README.md#the-start)
2. The learner answers or skips questions and can end the test early.
   The device saves answers and skips together when the test ends. The
   schedule uses those records for later reviews.
   [Exam rules](../core-package/knowledge/exams.md)
3. The learner reads the score and can review missed questions before
   leaving the results page.
   [Test results](../web-app/pages/knowledge/test/README.md#the-results)

The daily queue separately offers a delayed test at the start of a run,
once at least 28 days have passed since a baseline with answered questions.
It draws from those baseline answers. The delayed answers carry their own
measure and leave the ordinary review schedule alone.
[Baseline and delayed tests](../core-package/knowledge/baseline-tests.md)

## What each step stores, and what reads it

`knowledge-sync` stores each line the client sends, as
`../api/knowledge-sync.md` gives. The engine translates each exam's session
name at its edge.

| Step | Stores | Read later by |
|---|---|---|
| Start the test | an `exam_size` change if the selected size is valid and differs from the saved value | the next start dialog's size; the settings page |
| Each answer and skip, at the end | an answer, in `answers` | `knowledge-schedule`, for the question's state; `gating`, for passed groups; the queues |
| The test's end | a stint of mode `exam`, at its level | the export |

# A level exam

A user takes a test in one knowledge module and reads the result. A test is
the learner's name for a level exam. This page follows the `level-exam`
journey in `../model.toml`. It starts at a module's Take a test. It ends with
the test's score and its missed answers read back.

`../core-package/knowledge/exams.md` gives the rules of an exam, and this
page cites it rather than restating them. Each component below is named by
its id in `../model.toml`. Every rule in this journey runs on the device, in
`packages/core`.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Learn and review](workflows.md#learn-and-review) | Load published knowledge<br>Change study scope or availability<br>Set study limits<br>Grade a study answer and update review state<br>Take a Foundations practice exam<br>Derive knowledge progress<br>Persist and reconcile study records |

## 1. The way in

- Take a test, on a module's page, opens the test's start dialog.
  [A test](../web-app/pages/knowledge/test/README.md)

## 2. The start dialog

- **A test samples released groups in one module.** The module supplies the
  scope, and the learner chooses a size the open questions fill.
- **Start the test writes the test size**, the `exam_size` setting, where the
  size differs from the stored one. The settings page writes the same
  setting, which `account.md` follows.
- **A paused module can be chosen for a test**, as
  `../core-package/knowledge/queues.md` gives under Module status.

## 3. Running the test

- **`exams` draws the test's sample at its start.** The test is a fixed
  sample from one module's open groups at one level.
- **`answering` runs the test one question at a time, with no feedback until
  the end.** The bar names the question it is on, and the page reads no
  verdict per question. A skip is stored as a wrong answer.
  [Answering](../web-app/pages/knowledge/queue/README.md#answering)
- **The test stores its answers together at its end.** A test ended early
  stores the answers and skips given and its stint. The questions left
  unanswered count as skipped and are stored as nothing.
- **A test in a closed tab leaves no record.** A reload opens the start
  dialog, since a second draw would be a different test.
- **The test's answers carry no measure, so the schedule reads them.** Each
  answer moves its question's state as a queue's answer does. A baseline
  test's answers differ, as `../core-package/knowledge/baseline-tests.md`
  gives.

## 4. The result

- **The results show the score, the score by topic weakest first, and the
  counts of correct, wrong and skipped answers.** Each missed question reads
  back with every option's explanation.
  [The results](../web-app/pages/knowledge/test/README.md#the-results)
- **A test saves a stint.** The stint names no module and no topic, and no
  later read uses it beyond the export.

## What each step stores, and what reads it

`knowledge-sync` stores each line the client sends, as
`../api/knowledge-sync.md` gives. The engine translates each exam's session
name at its edge.

| Step | Stores | Read later by |
|---|---|---|
| Start the test | a setting change, `exam_size` | the next start dialog's size; the settings page |
| Each answer and skip, at the end | an answer, in `answers` | `knowledge-schedule`, for the question's state; `gating`, for passed groups; the queues |
| The test's end | a stint of mode `exam`, at its level | the export |

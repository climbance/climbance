# A level exam

A user takes a Foundations practice exam in one knowledge module and reads
the result. This page follows the `level-exam` journey in `../model.toml`. It
starts at a module's Take a test. It ends with the exam's score and its
missed answers read back.

`../core-package/knowledge/exams.md` gives the rules of an exam, and this
page cites it rather than restating them. Each component below is named by
its id in `../model.toml`. Every rule in this journey runs on the device, in
`packages/core`, on the web and on the phone alike.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Learn and review](workflows.md#learn-and-review) | Load published knowledge<br>Change study scope or availability<br>Set study limits<br>Grade a study answer and update review state<br>Take a Foundations practice exam<br>Derive knowledge progress<br>Persist and reconcile study records |

## 1. The way in

- Take a test, on a module's page, opens the module's practice exam setup.

## 2. The practice exam's choices

- **A Foundations practice exam samples released groups in one module.**
  The module supplies the scope, and the learner sets the size.
  [Exam choices](../web-app/pages/knowledge/exam/README.md)
- **The size field writes the exam size**, the `exam_size` setting, shortly
  after typing stops, at the press and on leaving the page. The settings page
  writes the same setting, which `account.md` follows. The size stands for
  every later practice exam.
- **A paused module can be chosen for a practice exam**, as
  `../core-package/knowledge/queues.md` gives under Module status.

## 3. Running the exam

- **`exams` draws the exam's sample at its start.** The exam is a fixed
  sample from one module's open groups at one level.
- **`answering` runs the exam one question at a time, with no feedback until
  the end.** The bar names the question count, and the page reads no verdict
  per question.
  [Answering](../web-app/pages/knowledge/queue/README.md#answering)
- **The exam stores its answers together at its end.** An exam stopped before
  its last question stores the answers given and its stint.
- **An exam in a closed tab or a killed app leaves no record.** A web reload
  returns to the exam's choices, since a second draw would be a different
  exam.
- **The exam's answers carry no measure, so the schedule reads them.** Each
  answer moves its question's state as a queue's answer does. A baseline
  test's answers differ, as `../core-package/knowledge/baseline-tests.md`
  gives.

## 4. The result

- **The summary shows the score, the score by topic and every missed
  answer.** Each missed answer reads back beside its key and its detail.
  [Summary](../web-app/pages/knowledge/queue/README.md#stopping-and-summary)
- **A practice exam saves a stint.** The stint names no module and no topic,
  and no later read uses it beyond the export.

## Where the web and the phone differ

`../core-package/screens.md` marks an exam and its results `by platform`, and
gives the reason.

- **The web runs an exam on its own page, and the phone on the quiz screen.**
  The web's exam page holds its sample in memory, so a reload returns to the
  choices without discarding a record. The phone has no reload, and its quiz
  screen runs every queue and exam.

## What each step stores, and what reads it

`knowledge-sync` stores each line the client sends, as
`../api/knowledge-sync.md` gives. The engine translates each exam's session
name at its edge.

| Step | Stores | Read later by |
|---|---|---|
| The size field | a setting change, `exam_size` | every later practice exam's sample; the settings page |
| Each exam answer, at the end | an answer, in `answers` | `knowledge-schedule`, for the question's state; `gating`, for passed groups; the queues |
| The exam's end | a stint of mode `exam`, at its level | the summary on the stop; the export |

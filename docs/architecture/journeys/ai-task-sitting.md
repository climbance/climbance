# An AI task at the desk

A learner opens a landed retrieval task, writes a retriever, runs it on the
visible set, grades it on the hidden set, and reads the slice that failed.
This page follows the `ai-task-sitting` journey in `../model.toml`. It starts
at the AI Engineering Tasks list. It ends with the hidden grading's slice scores
read beside the reference component's.

`../api/ai-sitting.md` gives every rule of the sitting and the reason for
each. `../web-app/pages/practice/ai-task/README.md` gives the pages. Each
component below is named by its id in `../model.toml`.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Practise and solve](workflows.md#practise-and-solve) | Open and grade an AI task<br>Execute untrusted learner code |
| [Author and publish content](workflows.md#author-and-publish-content) | Generate and qualify AI tasks |

## 1. The way in

- **AI Engineering Tasks lists landed tasks** at `/ai-engineering/tasks`.
  A task row opens its web sitting. The phone opens that page in a browser.
- **`ai-sitting` opens the learner's sitting on the task, or reads the one
  open.** `POST /api/ai-tasks/:task_id/sittings` answers the sitting with the
  served task, its attempts and the hidden gradings left.

## 2. The visible set

- **The learner writes a component in the editor and runs the visible set.**
  `POST /api/ai-sittings/:sitting_id/attempts` with `set: visible` stores the
  AI attempt and answers 202.
- **`ai-sitting` grades the attempt after the response, through `runner`.**
  The runner relays the run to the broker and answers each model call, as
  `../api/runner.md` gives. The page reads `GET /api/ai-sittings/:sitting_id`
  until the grading lands.
- **The visible grading names each case missed**, with its query, its
  expected document and what the component returned.

## 3. The hidden set

- **A hidden grading spends one of the sitting's allowed hidden gradings.** The
  grading names the score, each slice's score and the slices under their
  floors, and no case.
- **The sitting ends at its last hidden grading, or at the learner's End.**
  The page then shows the reference component's hidden scores beside the
  learner's, and the editor turns read-only.

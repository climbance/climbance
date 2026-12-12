# A sitting

The `sitting` journey in `../model.toml` follows a learner from choosing
a problem to reviewing a submission or leaving the editor.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Practise and solve](workflows.md#practise-and-solve) | Browse and pick an algorithm problem<br>Open a statement and recover editor work<br>Run a practice clock<br>Grade an algorithm submission<br>Record a technique claim and failure label<br>Report a problem and decide whether to keep it<br>Execute untrusted learner code |
| [Account and support](workflows.md#account-and-support) | Send feedback and surface client or runner faults |

## 1. Choosing a problem

The learner can follow the [pick](../api/pick.md), choose a rung on a
card, browse a technique or filter Problems. The pick can record a
prediction. Browsing starts no sitting.

## 2. Reading the statement

The [problem page](../web-app/pages/problems/problem/README.md) opens at
`/algorithms/problems/:problemSlug`. The learner can read the statement,
expand the techniques and related cards, or go back to the list or card
they came from.

## 3. The timer and the editor

The [editor](../flows/drill-loop.md#the-editor) resumes work in progress.
A new sitting after a solve opens on the signature. The learner can restore
a previous solution, which marks the attempt as `restored`.

Practice starts untimed. Start timer begins a timed sitting. Hiding the
page leaves the clock running. [Sitting](../api/sitting.md) explains pauses
and how the engine groups test runs and submissions.

## 4. Submitting

The learner can test selected cases before submitting against the
problem's cases. [Submission](../api/submission.md) checks the run caps
before calling the runner. A completed submission adds an attempt and its
verification. If the sandbox returns no result, the editor keeps the code
and reports that the run still counts.

## 5. Reading the result

The learner can inspect the first failing case, review code and verdicts
in Submissions, or return to the editor. A solve stops a running timer.
An untimed sitting stays open for improvements.
The [drill loop](../flows/drill-loop.md) explains how later attempts
affect the score.

## 6. Asking for a retirement

The learner can [report a problem](../api/retirement-requests.md) under
the statement, choosing `defective` or `copied` and adding a note.
The [author](author-review.md) can keep or retire it. A retired problem
shows a notice at its old address.

## What each step stores, and what reads it

| Step | Stores | Read later by |
|---|---|---|
| Start timer, and each pause, resume and stop | the timer, revised in place | `card-states`, for skipped rungs |
| Each completed submission | an attempt and its attempt verification | `mastery`, for execution; `template-schedule`, as a review where the problem was written for a template; `card-states`, for solved rungs |
| A completed test run | a test run | `sitting`, for grouping work on the problem |
| A submission or test run with no sandbox result | a run fault | the author's inbox |
| The retirement press | a retirement request | the author's inbox, through `author-reads` |

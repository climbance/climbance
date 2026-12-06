# An AI task

The task sitting opens on web at `/ai-engineering/tasks/:task_id` from
the Tasks listing. The phone lists the tasks and opens the selected
sitting in the browser. The sitting's back link returns to Tasks.
[Shell](../../shell/README.md#coding-workspaces)

`../../../../api/ai-sitting.md` gives the sitting rules.

## Overview and Drills

Overview links to Tasks and AI Engineering Foundations in Knowledge. The
drills page has no link, and opens from a saved link alone, as
[the overview](../ai-overview/README.md) gives. Choosing a drill kind there
opens a queue of released AI Engineering Foundations items filtered to that
kind.
[Queue](../../knowledge/queue/README.md)

## The listing

- **Each row names the task's setting, its documents, its hidden cases and the
  best hidden score.** A row reads `passed` beside the score once a hidden
  grading passed.
- **Each planted fault is a row of its own**, titled as a fix of the task's
  setting, under the task's build row.

## The task's page

- **Opening the page opens the sitting, or reads the one open on the task.**
  The path names the task rather than the sitting, since a task holds at most
  one open sitting per learner. A fix's path adds `?fix=` and its variant.
- **The brief includes the task interface, slice table, visible cases and
  documents.** The interface lists what the component defines and how
  `gateway` reaches the models. The visible cases and the documents are folded,
  since a corpus of 254 documents would push the table out of view.
- **The slice table names each slice, its hidden cases, its floor and the
  latest hidden score.** A slice under its floor reads in the destructive
  colour, so the slice that failed is the first thing read.
- **The task offers three actions**: run the visible
  set, grade on the hidden set, and end the sitting. Cmd+Enter runs the visible
  set, since a visible run spends nothing.
- **The editor opens on this browser's draft, then the last code submitted,
  then the starter.** The draft is kept per task, as a problem's unsent code
  is.
- **While a grading runs, every press is disabled and the page reads the
  sitting every 4 seconds.** A line says a hidden grading takes a few minutes.
- **Each grading reads as one line, the latest first.** A visible grading
  folds the cases it missed, each with its query, its expected document and
  what the component returned. A hidden grading names the slices under their
  floors and no case.
- **A hidden grading names each declared stage that did not earn its place,**
  in a line under its verdict. Its row lists each removed stage: the score
  without it and the interval on each change.
- **Each grading reads its tokens in a line under its verdict**: the mean
  and the most per query, and the index's, each against the task's budget.
  The line counts the queries over the budget, since a grading clearing the
  bar with one query over does not pass. A task with a budget states it
  under the interface. A visible query over the budget is folded with the
  missed cases, with its tokens.
- **Ending the sitting reveals the reference component's hidden score.**
  The aggregate and per-slice scores appear below the slice table. The
  editor becomes read-only and the actions give way to an ended message.
  Opening the task again starts a new sitting.
- **A fix shows its panel above the slice table.** The panel says the editor
  holds a working retriever with one planted fault. After a hidden grading,
  it names the slice the fault failed, the variant's score there, its floor
  and the fix's score.
- **A task with a design decision shows its panel above the slice table.**
  The panel holds the choice and the four predictions, and the hidden press
  stays disabled until the decision is taken. Once the sitting ends, the panel
  names the measured winner and lists each design's score and cost beside the
  prediction and its error.

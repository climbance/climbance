# An AI task

The pages at `/ai-tasks` and `/ai-tasks/:task_id`, under Practice, on the web
alone. The listing names every landed AI task, and the task's page holds the
learner's AI sitting on it. `../../../../api/ai-sitting.md` gives the rules
both pages follow, and the reason for each.

[`sitting.md`](sitting.md) draws the task's page at low fidelity.

- **The board links the AI tasks beside the short exercises.** A desk task is
  practice, as judging and filling are, so the row sits in the same panel.
- **The pages are web only.** A desk task is code written at the desk, and the
  phone has no keyboard for a retriever.
- **`packages/core` computes what the task's page says**: the facts line, the
  slice table, each grading's verdict and the hidden gradings left. A phone
  screen added later reads them the same way.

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
- **The left column holds the interface, the slice table, the visible cases
  and the documents.** The interface lists what the component defines and how
  `gateway` reaches the models. The visible cases and the documents are folded,
  since a corpus of 254 documents would push the table out of view.
- **The slice table names each slice, its hidden cases, its floor and the
  latest hidden score.** A slice under its floor reads in the destructive
  colour, so the slice that failed is the first thing read.
- **The right column holds the editor and its three presses**: run the visible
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
- **An ended sitting shows the reference component's hidden scores** under the
  slice table, and its editor is read-only. Opening the task again starts a new
  sitting.
- **A fix shows its panel above the slice table.** The panel says the editor
  holds a working retriever with one planted fault. After a hidden grading,
  it names the slice the fault failed, the variant's score there, its floor
  and the fix's score.
- **A task with a design decision shows its panel above the slice table.**
  The panel holds the choice and the four predictions, and the hidden press
  stays disabled until the decision is taken. Once the sitting ends, the panel
  names the measured winner and lists each design's score and cost beside the
  prediction and its error.

# The token budget

An AI task's token budget limits the tokens a submission's model calls may
spend. [`ai-task-grading.md`](ai-task-grading.md) gives the AI task record
that stores the budget, and the rule a submission passes by. This file gives
how the tokens are counted, how the budget is applied, and the tokens the
fixed retrieval components spend.

## Counting

- **A case's tokens are every token its model calls read or wrote.** The
  gateway counts each `embed` call with the embedder's tokenizer, and each
  `rerank` call with the reranker's tokenizer. A reranked pair counts the
  query and the document together, since the reranker reads them as one
  input. A `generate` call counts the provider's input and output tokens.
- **The count is taken outside the sandbox.** Each gateway reply carries the
  tokens its call spent. The driver adds that number to the case it is
  answering, or to the indexing pass while `index` runs.
- **The count is the tokenizer's attention mask**: the tokens the model read
  after it truncated the text. Padding is not counted. A regrade counts the
  same tokens, since the tokenizer is pinned with the model's files.
- **`cost` is a separate number, counted beside the tokens.** `cost` counts
  model inputs: each text embedded and each document reranked counts as one.
  The design decision and the ablation's interval read `cost`, as
  [`ai-activities/design-decisions.md`](ai-activities/design-decisions.md)
  gives.

## Applying the budget

- **A task stores two budgets**: `token_budget` for each case, and
  `index_budget` for the indexing pass. A task naming neither grades with no
  budget. The three landed retrieval tasks name none, since they landed
  before the budget existed.
- **The author names both budgets at generation**, with `climb ai-task
  generate --token-budget N --index-budget M`. The landing gate rejects the
  AI draft as `over_budget` when the reference component exceeds either
  budget, as
  [`landing-gate.md`](../cli/ai-task-generation/landing-gate.md) gives.
- **A case over `token_budget` scores as a wrong answer, and the grading
  does not pass.** The case's answer and tokens are kept. A submission that
  clears the bar with one case over the budget fails.
- **An indexing pass over `index_budget` scores every case as a wrong
  answer.** Every query is answered from that index, so no query was
  answered within the budget.
- **A hidden grading reports the mean tokens per case, the most tokens on
  one case, the indexing pass's tokens, and how many cases went over.** It
  names no case. A visible grading also reports each case's tokens.

## Measured on the landed retrieval tasks

Each fixed component was graded on the hidden set of the three landed tasks,
on the author's laptop, with the pinned embedder and reranker.
`climb-lab/research/ai_task_budget_measure.py` ran the gradings.

| Task | Component | Score | Mean tokens per query | Most | Index |
|---|---|---|---|---|---|
| `0c31c5` | reference | 0.955 | 1550.6 | 1861 | 34522 |
| `0c31c5` | baseline | 0.841 | 16.8 | 32 | 24746 |
| `0c31c5` | working | 0.947 | 16.8 | 32 | 34522 |
| `7a9807` | reference | 0.975 | 1492.7 | 1812 | 33757 |
| `7a9807` | baseline | 0.719 | 16.8 | 33 | 23751 |
| `7a9807` | working | 0.942 | 16.8 | 33 | 33757 |
| `c91039` | reference | 0.963 | 1545.8 | 1852 | 36149 |
| `c91039` | baseline | 0.805 | 17.3 | 27 | 25046 |
| `c91039` | working | 0.925 | 17.3 | 27 | 36149 |

- **Reranking spends about 90 times the tokens of embedding the query.** The
  reference reranks its candidates and spends about 1,500 tokens per query.
  The working component and the baseline embed the query alone and spend
  about 17. A budget between the two makes reranking a choice the learner
  pays for.
- **The overlapping chunks cost about 40% more to index.** The reference and
  the working component index about 34,500 tokens on each task, and the
  baseline, which does not overlap its chunks, indexes about 24,500.
- **A budget one token under the reference's most tokens fails the
  reference.** On each task the reference still cleared the bar, at 0.951,
  0.971 and 0.959, and failed with one query over the budget. An index
  budget one token under the reference's index scored every case at 0.

## Deferred

- The gateway refusing a call that would go over the budget. A case over the
  budget is scored once it has answered, and
  [`../sandbox/README.md`](../sandbox/README.md) gives what bounds a runaway
  until the refusal exists.
- The budgets of the next retrieval task. The first task generated with a
  budget sets them, using the figures above.

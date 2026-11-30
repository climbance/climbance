# AI task kinds

Each AI task kind's component interface, metric, slices, fixed components and
token budget. `ai-task-grading.md` gives the AI task record and the grading
every kind shares. `../cli/ai-task-generation/` gives how each kind's dataset
is written.

## Retrieval

A retrieval task asks for a retriever over a stated corpus of documents.

- **The interface is `index(documents, seed)` and `retrieve(query, k)`.**
  `retrieve` returns up to k document ids, best first. A submission may
  declare the stages `rewrite` and `rerank`. The identity of `rewrite` returns
  the query unchanged, and the identity of `rerank` returns the candidates in
  their order.
- **The metric is recall at 5 over each query's relevant documents.** Mean
  reciprocal rank is reported beside it and decides nothing.
- **The slices are five.** `typical` holds the plain queries. A `paraphrase`
  query shares no keyword with its document. An `identifier` query names an
  exact code or name, which keyword search finds. A `distractor` case has a
  near-duplicate document holding a different fact. A `split` case has its
  answer spanning a chunk boundary.
- **The baseline component** chunks without overlap and searches by vector
  alone. It fails the `identifier` and `split` floors. **The reference
  component** chunks with overlap, merges keyword and vector rankings, and
  reranks. It clears every floor.
- **The token budget** counts the embedding tokens of indexing and the
  embedding and reranking tokens per query. The reference spends about 1,500
  per query and the baseline 17, as `ai-task-budget.md` measures, so a
  budget between the two makes reranking a choice.
- **A hidden set of about 240 cases separates the two components.** On the
  first three retrieval tasks the reference led by 0.11, 0.26 and 0.16, where
  the gate requires 0.08 to 0.09. `split` separated on all three tasks and
  `identifier` on two, at about 54 and 63 cases each, and no other slice did.

## Extraction

An extraction task asks for a field extractor: a component reading one
invented document and filling the task's schema from it. The kind serves two
activities of `ai-activities/patterns.md`: the `extraction` pattern's field
extractor and the spine's step 3, the extractor under a token budget. It is
the first kind whose components call the hosted model.

### The interface and its stages

- **The interface is `prepare(schema, seed)` and `extract(document)`.**
  `prepare` is called once. `extract` is called once per case and returns a
  dict naming every field of the schema, each holding a value or `None`.
- **The gateway offers this kind `generate` alone.** The token budget then
  counts one unit, the provider's tokens. `embed` and `rerank` count texts
  and documents instead, which a budget in tokens cannot add up.
- **A submission may declare the stages `verify` and `repair`.**
  `verify(document, fields)` drops a value the document does not support, and
  its identity returns the fields unchanged. `repair(document, reply, error)`
  asks again for a reply the schema refused, and its identity returns the
  reply unchanged.

### The schema and the key

- **The schema is six to eight fields, each with a name, a type and a line
  describing it.** The types are `string`, `number`, `date` and `choice`. A
  `choice` field lists its values. Every schema holds at least one `date`,
  one `number` and one `choice` field.
- **Each case is one document**: its input is the document's text, and its
  expected answer is the key. The key gives each field's value, or null for
  an absent field.
- **The documents are the cases' inputs, never the task's `documents`.** A
  retrieval task's corpus is served whole, and a hidden extraction document
  must not be served. An extraction task's `documents` is empty.
- **The key is stored one entry per field, in the schema's order**, each the
  value as JSON, `null` for an absent field. `expected` then keeps its shape,
  a non-empty list of text.
- **Every document states at least one field.** A document stating none
  leaves its field F1 undefined.

### The metric

- **Each field of each case is scored against its key.** A value equal to a
  stated key is a true positive. A value on an absent field is a false
  positive. `None` on a stated field is a false negative. A wrong value on a
  stated field is both a false positive and a false negative.
- **An absent field answered `None` counts in neither precision nor recall.**
  A count of correct `None`s would let an extractor answering `None` on every
  field score on a schema most documents leave half empty.
- **Equality is decided by the field's type.** A `string` compares after
  casefolding and collapsing whitespace. A `number` compares as a JSON number,
  equal in value. A `date` compares as an ISO `YYYY-MM-DD` string. A `choice`
  compares exactly against its listed values.
- **An answer outside the schema scores every stated field as a false
  negative.** Outside the schema means a reply that is not a dict, that names
  a field the schema lacks or lacks one it names, or that holds a value of
  the wrong type. The schema-valid rate, the share of cases answered inside
  the schema, is reported beside the score and decides nothing alone.
- **The metric is field F1: each case's F1 over its fields, averaged over
  the cases.** Precision and recall over every field of the set are reported
  beside it. A visible grading also reports each field's precision and
  recall, and each case's answer beside its key.
- **The case's F1 is the score the case carries**, as recall at 5 is for a
  retrieval case. The bar, the floors and an ablation's paired interval then
  read it without a rule of their own. The landing gate's half-width for a
  score that is not a proportion is in
  `../cli/ai-task-generation/landing-gate.md`.

### The slices

Code decides each case's slice from the document, the key and the schema, as
`../cli/ai-task-generation/extraction.md` gives.

- **`absent`**: the document leaves a field of the schema out.
- **`distractor`**: the document states a date or a number that is no
  field's key, beside a stated field of that type. A second number field's
  own value is not a distractor.
- **`normalised`**: a stated value is written in the document in a form
  other than its key's, such as `3 March 2026` for `2026-03-03`.
- **`typical`**: a case in none of the three.

### The fixed components and the budget

- **The baseline component** pastes the document after a line listing the
  field names, asks for JSON, and parses the reply. It states no format and no
  rule for an absent field. On the sample set it failed the `absent`,
  `distractor` and `normalised` floors, mostly by answering outside the
  schema: a deposit as `GBP 150`, an absent field as `not yet paid`.
- **The reference component** delimits the document, states each field's type
  and format, asks for `null` where the document does not state a field, and
  asks for a quote beside each value. Its `verify` drops a value whose quote is
  not in the document, and its `repair` asks once more with the schema's
  error.
- **The token budget** counts each `generate` call's input and output tokens
  per case. A `repair` on every case, or a second sample per case, exceeds it,
  so the budget makes each extra call a choice.
- **On the hand-made sample set the reference scored 1.0 and the baseline
  0.25**, on 60 hidden cases under the chosen model. Removing either of
  the reference's stages changed no case's score there. The private
  repository's `content/ai-tasks/extraction/README.md` holds the
  measurement.
- **On the first three generated tasks, `normalised` alone separated the two
  components on every task.** The reference scored 0.983, 0.998 and 1.0 on
  the hidden set, and the baseline 0.594, 0.721 and 0.752. The baseline
  scored 0 to 0.05 on `normalised`, and 0.91 to 0.99 on `absent`.
  `distractor` separated on the first task alone.
- **The `absent` slice did not separate, against its design.** A generated
  document leaving a field out rarely invites a guess, so the baseline answers
  it null unprompted. An `absent` document planting a lure, such as a value of
  the field's type for another role, is the next thing to try.
- **Deferred: whether `verify` and `repair` earn their place.** Landing does
  not ablate, so the generated tasks have not measured it yet.

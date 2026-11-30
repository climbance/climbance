# Generating an extraction task

The flow of `README.md`, worked through on extraction. An extraction task's
dataset is a schema and the documents that fill it, each document one case.
`../../concepts/ai-task-kinds.md` gives the interface, the metric and the
slices. This file gives how the dataset is written, and where the flow
differs from retrieval's.

## The steps

1. The setting: the author names the task kind and the token budget, and the
   corpus site is shown the settings of every earlier extraction task.
2. The setting and the schema, from the corpus site's first call.
3. The documents, from the corpus site's later calls, each asked for one
   shape. Each document comes with its key.
4. The cases: code makes each document a case, and checks each stated value
   against the document's text.
5. The slices, decided by code from the document, its key and the schema.
6. The key site reads each document beside the schema, blind to the key, and
   fills every field. A case whose key the key site does not reproduce is
   dropped.
7. The split, the landing grading, the gate and landing, as `README.md` gives
   them for retrieval. Each grading's `generate` calls are recorded, as
   `landing-gate.md` gives.

An extraction task has no design decision yet, so no step measures one.

## The call sites

- **Extraction uses two of retrieval's three sites: the corpus site and the
  key site.** The schema is the question every document is asked, so no query
  site runs.
- **Each site keeps its retrieval role.** The corpus site writes the setting
  and the material. The key site confirms each key blind. A site outcome and
  its counters keep their shape, so `AICallSite` gains no value.
- **The key site runs on a configuration other than the task's hosted
  model.** A key site on the graded model would drop exactly the cases that
  model misreads, and the dataset would fit the model the reference calls.

## The schema

- **The corpus site's first call invents the setting and writes the schema**:
  six to eight fields, each named, typed and described in a line. A field's
  description says what the field is, so two fields of one type, such as an
  order date and a delivery date, are told apart by the description.
- **The first call also writes the titles of the documents**, one line each,
  so the later calls write documents of one kind about one setting.
- **Code checks the schema before any document is asked for.** A schema
  missing a `date`, a `number` or a `choice` field, or naming a field twice,
  rejects the AI draft as `no_value`.

## The documents and their keys

- **Each later call is asked for one shape of document.** The four shapes
  state every field, leave fields out, state a second value of a field's
  type, or write values in another form than the key's. The calls run
  concurrently, given the setting, the schema and the titles.
- **The corpus site returns each stated field's key and the span it is
  written as.** The key is the value in the field type's canonical form. The
  span is the text the document holds, such as `3 March 2026` for the key
  `2026-03-03`.
- **Code drops a document whose span is not in its text word for word**, or
  whose span the fixed parsers read as a value other than its key. A span the
  parsers do not read whole, such as `a dozen`, stays, and the key site
  confirms its key. A `string` field's key is its span, so a `string` value
  is always copied from the document.
- **Code drops a document stating no field.** Its field F1 is undefined.
- **The request aims the documents, and code decides each slice.** A
  document asked for an absent field that states the field anyway counts
  where the code puts it.

## The slices, decided by code

Each slice is read from the document's text, its key and the schema, in a
fixed order: `absent`, `distractor`, `normalised`, `typical`. A case in
several counts in the first.

- **`absent`**: some field's key is null.
- **`distractor`**: the text holds a date or a number that is no field's
  key, where the schema has a stated field of that type. Code finds every
  date and every number in the text with fixed parsers, outside the spans of
  `string` fields. A digit inside a name, as in `Unit 4 Builders`, is the
  name's own. A `string` field gets no `distractor` reading, since no parser
  finds every string of a type.
- **`normalised`**: some stated field's span differs from its key.
- **`typical`**: a case in none of the three.
- **Each slice needs at least 15 cases**, as for retrieval. A short slice is
  asked for again with the corpus site's call for that shape, at most twice,
  as `states.md` gives.

## The key site

- **The key site reads one document and the schema and fills every field**,
  `null` where the document does not state the field. It is shown no key and
  no span.
- **A case is kept when the key site's answer equals the key on every
  field**, under the metric's equality. A field the key site reads otherwise
  has two readings, and the case is dropped. A dropped case costs one
  document, as a retrieval case costs one query.
- **A disagreement on an absent field drops the case too.** A key site
  finding a value the corpus site left out means the document states the
  field after all.
- **The key site dropped 1 of 287 documents on the first three AI drafts**,
  and code dropped none. Each draft's first pass filled every slice past its
  count, so no shape was asked for again. A key site that agrees this often
  checks little. A later kind with harder documents measures it again.

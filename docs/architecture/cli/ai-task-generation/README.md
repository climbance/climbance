# AI task generation

`climb ai-task generate` writes AI tasks: each task's dataset, its cases and
the split into the visible set and the hidden set. A task lands only once the
fixed reference component clears its bar and the fixed baseline component
fails it, both graded on the server. `../../concepts/ai-task-grading.md` gives
the AI task record this command writes. The first task kind is retrieval, and
this file works the flow through on retrieval.

| File | Holds |
|---|---|
| [`states.md`](states.md) | The states an AI draft is stored at, the gates that reject one, and resuming one |
| [`landing-gate.md`](landing-gate.md) | Setting the bar and the floors, the margins, the two gradings, and landing |

## Generating a retrieval task

1. The setting: the author names the task kind and the token budget, and the
   corpus site is shown the settings of every earlier task of that kind.
2. The corpus, from the corpus site: the documents of an invented setting, each
   carrying planted facts.
3. The queries, from the query site: one query per planted fact, its key being
   the document that holds the fact.
4. The slices, decided by code from the query, its document and the corpus.
5. The key site reads each query beside its candidate documents and names the
   document that answers it. A case whose key the key site does not name is
   dropped.
6. The split: the cases are divided into the visible set and the hidden set,
   stratified by slice, from the seed stored on the AI draft.
7. The landing grading: the server grades the reference component and the
   baseline component twice each on both sets.
8. The gate sets the bar and the floors from those gradings, or rejects the
   AI draft. `landing-gate.md` gives the gate.
9. The task lands with its cases, its two components and their gradings.

## Every step

- **The reference component and the baseline component are fixed per task
  kind.** Each is reviewed code, written once and reused by every task of the
  kind. Generation varies the dataset and the token budget. A component a
  model wrote per task would need a check of its own.
- **The task stores each component's code as it was graded.** A later edit to
  the fixed component then moves no landed task's grading.
- **AI tasks of one kind are written one at a time.** The corpus site is shown
  the earlier tasks' settings, and two AI drafts in flight would be shown the
  same list. A readiness retest needs a task the learner has not met, as
  `../../concepts/ai-activities/readiness-bar.md` gives, and a task set in an
  earlier task's setting differs from it in its id alone.
- **Every model call goes through `../calls.md`**, and each site leaves a site
  outcome as a problem's sites do. `states.md` gives what an AI draft reuses
  from a problem's writing.
- **A landed task is never repaired.** An `AITaskCase` is append-only, and an
  AI attempt's score is read against the cases it was graded on. A fault in a
  landed task retires it, and a new AI draft writes its replacement.

## The corpus and the setting

- **The corpus is set in an invented setting**: a fictional organisation, place
  or product, named and described in a line. A fact no model has read cannot be
  answered from memory, so the key site and a learner's generation calls must
  read the documents to answer.
- **The setting is a field of the task.** The settings of earlier tasks are
  read from the store, so the corpus site writes a setting unlike each of them.
- **Each document carries its planted facts as marked sentences.** The corpus
  site returns each document's text and the offsets of each planted fact in it.
  Code checks that each offset falls inside the document, and drops a fact
  whose offset does not.
- **The corpus site is asked for documents shaped for each slice**: a document
  holding a unique code, and pairs of near-duplicates that differ in one fact.
  The request aims the corpus. Code decides each case's slice afterwards, as
  the generator's difficulty label is a reading and the stored difficulty is
  measured.

## The queries and the key

- **Each query is written for one planted fact**, and the document holding the
  fact is the query's key. A retrieval case has one relevant document, so
  recall at 5 reads as whether the key is among the first five returned.
- **The query site is shown the planted fact and its document, never the rest
  of the corpus.** A query written with the corpus in view would be phrased
  against the other documents, which the slices measure by code instead.
- **The key site is blind to the key.** It reads the query and the candidate
  documents, and names the one document that answers the query, or none.
- **The candidates are the ten documents a keyword ranking puts first, with the
  key added where the ranking left it out**, in an order shuffled by the AI
  draft's seed. The keyword ranking is code over the corpus, so a paraphrase
  query's key still reaches the key site.
- **A case the key site disagrees with is dropped, and the task is not
  rejected.** Naming another document means a second document answers the
  query, and naming none means the key does not. Either way the case has two
  readings, and a dropped case costs one query where a rejected task costs the
  corpus.

## The slices, decided by code

The five slices of `../../concepts/ai-task-grading.md`, each read from the
query, its key and the corpus. Code decides each one, and the code is
deterministic on any machine. A slice read through an embedding would round
differently on the author's arm64 and the server's x86.

- **`paraphrase`**: the query and its key share no content word. A content
  word is a lowercased word outside a fixed stopword list.
- **`identifier`**: the query holds a token found in its key and in no other
  document.
- **`distractor`**: another document's similarity to the key is above a fixed
  threshold. The similarity is Jaccard overlap over word trigrams.
- **`split`**: the planted fact spans a chunk boundary of the baseline
  component's chunking. The baseline's chunk size is fixed per kind, so the
  boundary is known before any grading.
- **`typical`**: a case in none of the four.
- **A case in two slices is dropped.** A slice's floor then reads one
  difficulty. A `paraphrase` query on a document with a near-duplicate would
  otherwise count toward two floors.
- **Each slice needs a least count of cases in the hidden set.** A slice short
  of it after the drops is asked for again, as `states.md` gives. The count
  follows from the confidence half-width `landing-gate.md` requires, and the
  value is set with the hidden set's size.

## The split

- **The cases are split into the visible set and the hidden set within each
  slice**, so each set holds every slice in the same proportion. A set missing
  a slice would leave that slice's floor unread or unpractised.
- **The split is drawn from a seed stored on the AI draft and on the task.** The
  same cases and the same seed give the same split. The visible share is a
  setting of the run, stored on the task.

## The landing grading runs on the server

- **The stored gradings are the server's.** The local models' floats can differ
  between the author's arm64 and the server's x86, as `../../sandbox/README.md`
  gives, so a score measured on the author's laptop may not be the score the
  server reproduces.
- **The command runs off the server, and the grading runs on it.** Every step
  before the landing grading writes the local store, as a problem's generation
  does. The landing grading sends the two components and both sets to the
  server, which grades them through the broker and the model gateway and
  returns the gradings. The server stores nothing from the exchange.
- **The command reaches the server's grading by SSH, on a key with a forced
  command.** The forced command runs `climb ai-task grade` in the API's
  container, which reaches the broker and the local models. The key runs that
  command and nothing else, as the deploy key does in
  `../../concepts/deployment.md`. The SSH tunnel to Postgres opens no route to
  the broker, which only the API's network reaches.
- **A landing grading is admitted under the broker's lock**, as any AI run is.
  A learner's submission waiting behind it is refused past the broker's bound,
  so a sweep is run while no learner practises. A queue of its own is deferred
  with the AI gradings', in `../../concepts/ai-task-grading.md`.
- **A landed task reaches the deployed store by the corpus copy.** `climb
  copy-corpus` carries the task with its cases, its components, its gradings
  and the site outcomes that landed it, as it carries a problem in
  `../README.md`.

# Working with AI

Working with AI is the practice of checking and steering a model's work. It
runs on all four tracks: algorithms, Python, AI engineering and System Design.
This file gives the catalogue of its exercises, the records each one leaves,
the part of mastery each counts toward, and the assistant a sitting talks to.
`terms/log.md` under `## Working with AI` defines the words it uses.

## The rule every exercise follows

- **Every flaw a user is served is proved by the track's own check before it
  is served.** The check is the problem's cases on algorithms, running the
  snippet on Python, the harness on the hidden set on AI engineering, and the
  witness on System Design. A flaw no check proves could be no flaw at all.
- **No second prover is built.** Each track's check already decides a pass
  for that track's own items, so a shared prover would duplicate four checks.
- **The flaw is never a model's own.** A model-work item and a seeded
  suggestion serve a stored mutant, variant or planted flaw. A flaw a model
  wrote live has not been proved, and a catch could not be judged against it.
- **A flaw found in a model's work is never a solve.** Finding a wrong line
  in code a model wrote is reading code. Execution counts writing a correct
  solution, as `../api/mastery.md` gives.

## The catalogue

Four kinds of flawed work, and three kinds of sitting with a model in it.

| Kind | Algorithms | Python | AI engineering | System Design | Proved by |
|---|---|---|---|---|---|
| Flawed code | the bug exercise | once runnable problems exist | the fix; Spot the flaw | | cases; harness; the drill's `check` |
| A flawed claim | the growth claim | the output claim | | a wrong premise in an estimate | the separating case; running the snippet; the witness |
| A flawed design | | | the design review of an eval | the design-flaw item | the witness; the flaws' witness runs |
| A weak instruction | the instruction exercise | | the `prompting` pattern | | cases |
| A live assistant | the assisted sitting | | the assisted desk sitting | | cases; harness |
| A seeded assistant | the seeded sitting | | the seeded desk sitting | | cases; harness |

- **The bug exercise is a fix sitting on a corpus problem.** The statement is
  served beside the problem's canonical carrying one mutant, as code an
  assistant wrote. The user taps the wrong line, then submits a fix, which
  the problem's cases judge.
- **The bug exercise's mutant fails at least one of the problem's cases.** A
  mutant killed only by a fuzz input fails no case the user can be shown. The
  mutant rules of `../cli/exercise-items.md` apply as well: none on the
  harness, none that only slows the form.
- **The judging exercise stays as it is.** Its items are templates' forms
  with no statement, and no problem's cases can judge a fix of one.
- **The growth claim is one item kind for the growth comparison and the
  complexity claim.** It shows a problem's canonical and its naive solution
  with a claim about which fails first and at what size. The claim is clean
  or wrong, and the separating case's size decides it.
- **The output claim is a model's prediction of what a Python snippet
  prints.** The snippet comes from the module's output questions, and running
  it refutes the wrong claim. A claim the run does not refute is not served.
- **The design-flaw item and the wrong-premise estimate are System Design's.**
  `system-design-drills` in the plan builds them, and each witness run proves
  its key. They follow this file's record and rule.
- **The AI engineering exercises keep their own records**, which already
  follow this file. `ai-activities/planted-faults.md` gives the fix and
  `../content-repo/ai-drills.md` gives Spot the flaw.

## The instruction exercise

- **The user writes an instruction for a corpus problem, and a model writes
  `solve` from the instruction alone.** The model is given the instruction
  and the signature of `solve`, and no statement. The problem's cases judge
  the code the model returned.
- **The instruction exercise is a sitting of assistance `instruction`.** Each
  instruction is one turn, the model's code is the turn's suggestion, and the
  suggestion is submitted unchanged as an attempt. The user revises the
  instruction and tries again, up to five turns a sitting.
- **After a failed attempt the sitting shows the model's code and the first
  failing case.** The user can then see which part of the instruction the
  model misread.
- **The model answers greedy.** A sampled model could fail one instruction
  and pass the same instruction resent, and the verdict would measure the
  sampling.
- **An instruction holding code is not refused.** A user who pastes a
  solution misleads only their own record, as `../README.md` gives for every
  verdict.

## The records

Each exercise leaves its record in one of two homes, chosen by whether the
exercise needs typing.

- **A model-work item answered by a tap or a choice is a question of its
  track's module.** Its answer is an `answers` row of the knowledge log, so
  both clients serve it offline and the queues schedule it. The Python output
  claim, Spot the flaw and the System Design items are such questions.
- **The growth claim is the exception, and is a short exercise.** It is built
  from the corpus, which the snapshot does not carry. A `GrowthAnswer` stores
  one answer, as `../api/short-exercises.md` stores a judgement.
- **Every model-work item's answer carries the same fields**: whether the
  user called the work clean, the line or the option the user tapped, and
  whether it locates the flaw. Spotting and locating are counted apart, as
  `../api/short-exercises.md` gives.
- **Every exercise a user types in is a sitting with an `assistance`.** The
  values are `fix`, `instruction`, `assisted` and `seeded`, and a sitting
  with no model in it has none. `Sitting` and `AISitting` carry the same
  field, so one reader of the log separates them.
- **A fix sitting or a seeded sitting names its flaw.** On algorithms the
  flaw is the problem's mutant, named by the rule `terms/corpus.md` gives. On
  AI engineering the flaw is the task's variant, which `AISitting` already
  names.
- **A fix sitting stores the line the user tapped before editing**, as
  `located_line`. The sitting is revised in place, and the tap happens once.
- **An `AssistantTurn` stores one turn**: its sitting, the user's message,
  the reply, the call that answered it, its tokens and `created_at`. It names
  a `Sitting` or an `AISitting`, exactly one, as a `ModelRecording` names its
  owner.
- **A `Suggestion` stores one code block of a reply**: its turn, its code, and
  the flaw it carries where the sitting seeded one. A `SuggestionEvent` stores
  each time the user inserts it into the editor and each run after that.
- **A suggestion's fate is derived, never stored.** The fate is `rejected`
  when the suggestion was never inserted. Otherwise it reads the next
  submission. Its lines changed before it make `changed`, a run before it
  makes `run`, and neither makes `accepted`.
- **A seeded flaw is caught when the first submission after its insertion no
  longer carries the flaw.** A flaw the submission carried, failed by the
  cases, is not a catch. A seeded suggestion never inserted is counted apart,
  since ignoring a suggestion is not finding its flaw.
- **The turns, the suggestions and their events are private log data.** They
  are exported and erased with the user's log, as `log-records.md` gives.

## Mastery

- **A model-work item answered in a queue counts toward knowledge**, as every
  question does under `../api/mastery.md`. The question carries the
  techniques its subtopic names, and a Python item carries none.
- **No model-work item counts toward recognition.** Recognition is seeing
  that a problem needs a technique nobody named. A model-work item shows the
  approach in the code or the design it serves, so no technique is left to
  spot.
- **The growth claim counts toward no part of mastery.** The board shows its
  rate beside mastery, as it shows the judgement rates.
- **A sitting with an assistance counts toward no execution and no ability.**
  The user did not write the solution alone. The template schedule, the card
  states and the rating read only sittings with no assistance, so an
  assisted solve neither reviews a template nor solves a rung.
- **The fix on AI engineering counts toward the readiness bar.** Step 6 of the
  bar is fixing a planted fault, so the fix sitting is the skill the step
  names. `ai-activities/readiness-bar.md` gives the bar.
- **No readiness sitting and no cold sitting has an assistant.** Each one
  measures what the user does alone.
- **The board shows each sitting kind's own rate**: fixes passed, instructions
  passed, assisted solves, and seeded flaws caught. Whether a rate enters
  mastery is measured by the stored predictions, as for the judgement rates.

## The assistant

- **The assistant is the hosted model AI tasks generate with:
  `deepseek/deepseek-v4.1-flash-1017`, pinned to `baidu/fp8`, effort `none`.**
  `../sandbox/generation.md` gives the measurement it was chosen by. One model
  then answers both the learner's component and the assistant beside it.
- **Each turn goes through `calls.ask`, so the call log holds it.** The
  temperature is the provider's default, since an assistant answering the
  same question the same way twice is no closer to a real one.
- **The engine, not the client, enforces the budget: 40,000 tokens a
  sitting, input and output together.** A turn past the budget is refused,
  and the sitting goes on without the assistant. A client that enforced the
  budget could be bypassed by one request.
- **A reply is capped at 2,000 output tokens.** A whole `solve` for a corpus
  problem fits well within that cap.
- **A turn carries the user's id, so the daily call cap counts it.** The cap
  is the one `../sandbox/generation.md` names.
- **The assistant is told what the page shows the user.** It is sent the
  statement, the signature, the sitting's earlier turns and the editor's code
  at the turn. On the AI desk the statement carries the component interface.
- **The assistant is never told the cases beyond the statement's examples,
  the canonical, the techniques, the card, the difficulty or the seeding.** A
  hint the user was not given would make the assistant an oracle.
- **The seeded turn's reply is the stored flaw, worded as the assistant's
  own.** A sitting seeds at most one flaw, and not every sitting is seeded.
  The user is told in advance that the assistant may be wrong, never when.
- **An assisted sitting runs the user's code on arguments the user types.**
  The run returns what `solve` gave, judges nothing and mints no attempt. The
  run caps count it as a submission, as `../api/submission.md` gives.
  Without a run short of submitting, no flaw could be caught before the cases.

## Deferred

- The model and the budget beyond their starting values, until the first
  assisted sittings show how many tokens one uses.
- The turn at which a seeded sitting seeds, and the share of sittings seeded.
- How the board draws each sitting kind's rate.
- The form each exercise takes on screen, written apart.
- The bug exercise on the phone. The fix there may be picked from the line's
  mutants, each run against the cases, rather than typed. The record stays
  the same.

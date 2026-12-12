# Working with AI

The algorithms editor can open a stored assisted sitting. A learner sends
a message with the current editor files, can insert code from the reply,
and can run or submit it. The API stores the conversation and the attempt.
The [sitting rules](../api/sitting.md) describe admission and readback.

## Planned exercises

The catalogue below records the design for extending assisted practice
across tracks. The live algorithms assistant is available today. The other
exercise kinds describe planned workflows.

| Kind | Algorithms | Python | AI engineering | System Design | Proved by |
|---|---|---|---|---|---|
| Flawed code | the bug exercise | once runnable problems exist | | | cases |
| A flawed claim | the growth claim | the output claim | | a wrong premise in an estimate | the separating case; running the snippet; the witness |
| A flawed design | | | | the design-flaw item | the witness |
| A weak instruction | the instruction exercise | | the `prompting` pattern | | cases |
| A live assistant | the assisted sitting | | | | cases |
| A seeded assistant | the seeded sitting | | | | cases |

- **The bug exercise is a fix sitting on a corpus problem.** The statement is
  served beside the problem's canonical carrying one mutant, as code an
  assistant wrote. The user taps the wrong line, then submits a fix, which
  the problem's cases judge.
- **The bug exercise's mutant fails at least one of the problem's cases.** A
  mutant killed only by a fuzz input fails no case the user can be shown. A
  mutant that only slows the canonical makes no item either. A timeout is a
  fact about the machine, and reading the code cannot find it.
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

## Planned instruction exercise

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

- **An `AssistantTurn` stores one turn**: its sitting, the user's message,
  the reply when available, the call id, its token charge and `created_at`.
- **A `Suggestion` stores one code block of a reply**: its turn, its code, and
  its source line. A `SuggestionEvent` records an insertion into the editor
  and subsequent assisted custom runs.
- **A suggestion's fate is derived, never stored.** The fate is `rejected`
  when the suggestion was never inserted. Otherwise it reads the next
  submission. Its lines changed before it make `changed`, a run before it
  makes `run`, and neither makes `accepted`.
- **The turns, the suggestions and their events are private log data.** They
  are exported and erased with the user's log, as `log-records.md` gives.

## Planned exercise records

Each exercise leaves its record in one of two homes, chosen by whether the
exercise needs typing.

- **A model-work item answered by a tap or a choice is a question of its
  track's module.** Its answer is an `answers` row of the knowledge log, so
  the web app serves it offline and the queues schedule it. The Python output
  claim and the System Design items are such questions.
- **The growth claim is the exception.** It is built from the corpus, which
  the snapshot does not carry. A `GrowthAnswer` stores one answer, private
  and append-only, keyed to its user and to the item it answered.
- **Every model-work item's answer carries the same fields**: whether the
  user called the work clean, the line or the option the user tapped, and
  whether it locates the flaw. Spotting and locating are counted apart. A
  user who senses a flaw and taps the wrong line reads code differently from
  a user who finds the line.
- **Every exercise a user types in is a sitting with an `assistance`.** The
  values are `fix`, `instruction`, `assisted` and `seeded`, and a sitting
  with no model in it has none.
- **A fix sitting or a seeded sitting names its flaw.** The flaw is the
  problem's mutant, named by the rule `terms/corpus.md` gives.
- **A fix sitting stores the line the user tapped before editing**, as
  `located_line`. The sitting is revised in place, and the tap happens once.
- **A seeded flaw is caught when the first submission after its insertion no
  longer carries the flaw.** A flaw the submission carried, failed by the
  cases, is not a catch. A seeded suggestion never inserted is counted apart,
  since ignoring a suggestion is not finding its flaw.
## Mastery

Assisted attempts contribute no game to the learner's ability. The
algorithms board can show the submitted verdict in history while keeping
the unassisted execution score separate.

**Planned.** Model-work questions would contribute knowledge evidence.
Fixes, instructions, growth claims and seeded exercises would have their
own rates beside mastery.

## The assistant

- **The assistant is the hosted model the classifier calls:
  `deepseek/deepseek-v4.1-flash-1017`, pinned to `baidu/fp8`, effort `none`.**
  `../cli/classifier.md` gives that model's measured latency and cost per
  call.
- **Each completed call records a reply or a failure.** Reported cost is
  stored even when zero. Missing cost stays unknown. The assistant waits
  up to ten minutes and records a failed turn on timeout. The learner can
  continue the sitting.
- **The engine, not the client, enforces the budget: 40,000 tokens a
  sitting, input and output together.** A turn past the budget is refused,
  and the sitting goes on without the assistant. A client that enforced the
  budget could be bypassed by one request.
- **A reply is capped at 2,000 output tokens.** A whole `solve` for a corpus
  problem fits well within that cap.
- **A turn carries the user's id, so the daily call cap counts it.** The cap
  is the one `../api/README.md` gives under `## Model calls`.
- **The assistant is told what the page shows the user.** It is sent the
  statement, the signature, earlier answered turns and the files supplied
  with the message.
- **The assistant is never told the cases beyond the statement's examples,
  the canonical, the techniques, the card, the difficulty or the seeding.** A
  hint the user was not given would make the assistant an oracle.
- **Planned.** A seeded sitting could include one stored flaw in a reply.
  The learner would know in advance that the assistant can be wrong.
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

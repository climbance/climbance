# Working with AI

The algorithms editor can open a stored assisted sitting. A learner sends
a message with the current editor files, can insert code from the reply,
and can run or submit it. The API stores the conversation and the attempt.
The [sitting rules](../api/sitting.md) describe admission and readback.

## Planned exercises

These exercises extend assisted practice across tracks.

| Kind | Algorithms | Python | AI engineering | System Design | Proved by |
|---|---|---|---|---|---|
| Flawed code | the bug exercise | once runnable problems exist | | | cases |
| A flawed claim | the growth claim | the output claim | | a wrong premise in an estimate | the separating case; running the snippet; the witness |
| A flawed design | | | | the design-flaw item | the witness |
| A weak instruction | the instruction exercise | | the `prompting` pattern | | cases |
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
- **System Design uses a design flaw or a wrong premise in an estimate.**
  A witness run proves the answer in each case.
- **A seeded sitting presents one stored flaw as an assistant suggestion.**
  The learner knows in advance that the assistant can be wrong.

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
- **Fix sittings and seeded suggestions identify a served mutant** by the
  canonical solution id and the full SHA-256 digest of its runnable code
  encoded as UTF-8. Store the code and the case proving the flaw under
  that name so both remain available after retirement. Changing mutation
  operators can change which variant occupies a given position in the list.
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

The assistant uses `deepseek/deepseek-v4.1-flash-1017`, pinned to
`baidu/fp8` with effort `none`. The engine supplies only information
available to the learner. It leaves out hidden cases, canonical solutions,
technique tags, cards and difficulty so the assistant cannot give away
the answer from the grading data.

[Assisted sittings](../api/sitting.md#the-live-assistant) define the prompt,
token budget, custom runs and suggestion tracking.
The [API](../api/README.md#model-calls)
sets the daily cap and handles timeouts. After a failed call the learner
can continue working.

## Deferred

- The model and the budget beyond their starting values, until the first
  assisted sittings show how many tokens one uses.
- The turn at which a seeded sitting seeds, and the share of sittings seeded.
- How the board draws each sitting kind's rate.
- The form each exercise takes on screen, written apart.
- The bug exercise on the phone. The fix there may be picked from the line's
  mutants, each run against the cases, rather than typed. The record stays
  the same.

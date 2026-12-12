# Recalling a template

The learner writes a form from memory and runs it against the template's
cases. The web trainer withholds the stored form until after grading.

<!-- generated from model.toml by `just model-views`, never edited: the flow -->

```mermaid
sequenceDiagram
    participant learner as Learner
    participant web_app as Web app
    participant recall as Recall
    participant runner as Runner
    participant broker as Broker
    participant sandbox as Sandbox
    participant database as Postgres
    participant template_schedule as Template schedule
    learner->>web_app: practises in a browser [a web browser]
    web_app->>recall: types a template from memory
    recall->>runner: runs the typed form against the template's cases
    runner->>broker: asks for one run: code, arguments, cap
    broker->>sandbox: starts one container per run, the run on standard input [docker run -i]
    recall->>database: appends each recall attempt
    template_schedule->>recall: replays each recall attempt as a review
```

<!-- end of the generated flow -->

## 1. The start

The learner can practise a specific form without starting a card run. The
[recall page](../web-app/pages/cards/recall/README.md) keeps the template
in the URL so a reload opens the same exercise.

## 2. The draw

Only templates with cases enter the draw. The trainer prefers a form the
learner has never recalled, then the least recently recalled. The
[pick](../api/pick.md) schedules reviews separately.

## 3. The trigger

A drawn recall shows the trigger and hides the title and position. The
learner has to recognise which form to use. Opening a template by name
shows its title and lets the learner switch forms. The exercise still
requires writing the form from memory.

## 4. The signature

- **The signature is shown.** The cases call the form with a parameter order,
  and that order has to be stated somewhere, as
  `../cli/generation/test-cases.md` says of a statement. A signature the user
  infers wrongly fails every case for a form recalled correctly.
- **The file is otherwise blank, and the editor proposes no library name.**
  The editor `drill-loop.md` gives holds the same rule, and a solver offered
  `bisect_left` after three characters has recalled no form.

## 5. The hints

The web trainer offers notes before grading and reveals the form on
request afterwards. The [recall API](../api/recall.md) also understands
attempts that used the form as a hint.

## 6. The run

- **The trainer runs the file rather than comparing it with the stored form.**
  A comparison would fail a reproduction that renamed a variable, and pass one
  that copied the form with its loop condition inverted.

## 7. The result

- **The result names the template and offers its form.** The verdict, the
  cases and the hints taken read beside the title, and the form is revealed on
  a press rather than printed. A user who failed to recall a form learns which
  form it was, and decides whether to read it.
- **The engine stores a `RecallAttempt` with the results and hints.**
  Subsequent [practice runs](../api/recall.md#practice-after-a-recall)
  leave that grade unchanged.

## Deferred

Only use answers each of these:

- How many templates one recall asks for before it stops.
- Whether a template authors a hint of its own beside the two.
- How a template whose form is a class is exercised, since the cases call one
  function.
- How a form answering with one of several valid orders is checked, since a
  case carries a value rather than a predicate.
- The step a failed recall leads to, which the scheduler settles.

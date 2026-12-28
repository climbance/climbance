# Lab calls

How the API records each [call to a model](lab-models.md) that a request of the
[lab](lab.md) makes, and what the page sees of it.

## The recorded calls

| Table | Holds |
|---|---|
| `calls` | The [call log](../cli/calls.md)'s record: the prompt, the reply, the exact model, the tokens, the cost and the user |
| `lab_model_calls` | The lab's use of that call: its operation, its tier, when it was sent and due on the lab's clock, its state, the error the code received, whether the provider caused it, and the JSON it asked for |

- **A call is recorded before it is sent, and completed once.** A server that
  stops during the call then leaves a trace of it. Its cost stays unknown.
- **A call is refused unsent where its request has ended.** The record and the
  request's state are read under one lock.
- **A reply checked against a class completes its two records apart.** The
  tokens are stored as the reply comes, and the state once the sandbox says
  whether it matched.
- **A cancelled request ends at once, and its call goes on.** The model charges
  for the call either way, so the API waits for the reported cost. The call
  ends as `unanswered`, since the code never received the reply.
- **A result that comes after the account was erased is dropped.**
- **A cut-off or empty reply keeps its tokens, its cost and any text it had.**
  The code receives an error, and the model charged for the reply.
- **An unknown cost is stored as none, never as zero.** A provider that failed,
  a call past its 60 seconds and a stopped server report no cost.
- **An error is recorded in the lab's own words, in both tables.** The account's
  export carries them, and a provider's words can hold details of the server's
  account.
- **A failed call says whether its provider caused the failure.** A provider
  that is down ends a [check](lab-checks.md) without a verdict. A prompt that is
  too long counts against the system.
- **A lab call stores none of the model's reasoning.**
  [ADR 0003](../decisions/0003-run-replay.md) keeps it out of the lab's
  history.
- **A null character, and half of a surrogate pair, are stored escaped.** A
  text column refuses each. The model and the code receive the original.
- **A call that was never sent leaves no record.** An unknown tier, an empty
  prompt, a server without models and too few
  [credits](lab-models.md#the-credits) are the reasons. The operation's error
  names the reason where the code does not catch it.

## The calls a page sees

- **The page sees a call once the lab's clock reaches the moment it was sent,
  and its outcome once the reply is due.** The code runs ahead of the clock, so
  the record holds both earlier.
- **The stream of changes tells a page at each of those moments.** The clock
  alone moves then, and no step is recorded.
- **A trace lists its calls without their prompts and replies.** The stream
  sends the whole request at each change, and one prompt can be 1 MiB. A route
  of its own answers the texts of one call.
- **A request that ended early can hold calls the page never sees.** The code
  sent them ahead of the clock. The call log and the spend page count them.
- **The page reads tokens and no cost.** A learner's unit follows from the
  tokens and the tier. The author pays a provider in dollars, and only
  the [spend page](../web-app/pages/author/spend/README.md) shows them.
- **An opened call gives the provider's real time**, apart from the simulated
  wait set as the call was sent.
- **Reading a request calls no model.**

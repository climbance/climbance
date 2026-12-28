# Lab models

How a worker of the [lab](lab.md) calls a model, and which models answer.
[Lab requests](lab-requests.md#a-wait-for-a-model) gives what a wait does to the
lab's clock.

## A call to a model

A worker's code calls a model from the module `lab` and waits for its reply:

```python
from lab import call_model


def answer(passage, question):
    reply = call_model(f"{passage}\n\n{question}", tier="small")
    return reply.text
```

- **A server without an OpenRouter key has no models**, and each call there
  raises `ModelError`. [The models](#the-models) gives the others.
- **The code names a tier, `small` or `large`, and no default stands in for
  it.** Choosing the tier is one of the main decisions in a lab.
- **The reply is an object with a `text` and
  [its tokens](#the-tokens-of-a-call).** A worker that returns it whole passes
  on a record of the three fields.
- **The API makes the call.** The sandbox has no network and no credentials, so
  the entry process writes the call as a line and reads the reply as one.
- **The sandbox stays open during the wait.** Running the code again with the
  replies it already had could take another path, since code can read the clock
  or a random number. It would also count its first part twice.
- **A failed call raises `ModelError`, which the code can catch.** An unknown
  tier, and a prompt or a reply over 1 MiB, fail the call too.
- **The 5 seconds cover every part of the code together, and no wait.** A loop
  of calls would otherwise get 5 new seconds after each reply.
- **An operation has 300 seconds of real time, its waits included.** Past them
  it answers an error that says so, and the session ends. A loop of calls would
  otherwise hold the broker's slot.
- **A call is refused while the code loads.** Loading comes before the request
  is recorded, and again for each operation.
- **A call is refused from any thread but the worker's own.** The limit is held
  on that thread alone. Two calls would also wait on one line.
- **The API checks the sandbox's lines itself.** The worker shares a process
  with the entry process and could write a line of its own. The API measures
  the code's time, the operation's time and each text. A second line during a
  wait stops the worker.

## Asking for JSON

`json` asks for JSON in place of text. `True` takes any JSON, and a Pydantic
class takes a reply that matches it:

```python
from pydantic import BaseModel

from lab import call_model


class Answer(BaseModel):
    text: str
    quote: str


def answer(report, question):
    reply = call_model(f"{report}\n\n{question}", tier="small", json=Answer)
    return reply.data
```

- **`reply.data` holds the parsed value, or an object of the class.** `text`
  keeps the reply as it was written. Without `json`, `data` is `None`.
- **A reply that is not JSON, or does not match, raises `ModelError`.** The
  error names the field, and its `text` holds the reply. The lab never asks
  again by itself, since each call uses credits.
- **The provider enforces the setting, and the lab checks every reply.** The
  provider receives the JSON Schema that Pydantic makes from the class. `NaN`
  and `Infinity` are no JSON.
- **A field of the wrong type can fill a reply with blank space.** Asked how
  many visits there were, with `value: str`, the small model wants to write a
  number and the class allows text alone. On 2026-12-28 all 18 such calls wrote
  blanks up to the limit of 4,000 tokens. With a number type, or a prompt that
  asks for quotes, all 18 were right. The error names this cause.
- **`True` can bring a list wrapped in an object.** The providers' JSON mode is
  made for objects. A worker that needs a list names a class holding one.
- **The API parses the reply, and the sandbox checks it against the class.** The
  API never loads a learner's code, and a check counts as the code's own time.
- **A schema written as a dict is refused.** Pydantic cannot check a reply
  against one, so the lab would need a second checker.
- **The schema counts as input**: in the credits, the wait and the 1 MiB.
- **A class that contains itself has its schema rewritten.** Pydantic puts a
  reference at the top, which Mistral refused on 2026-12-26.
- **A worker imports Pydantic at the top of its file.** Loading is no part of
  the operation. The import takes about 60 ms, a minute of simulated time.
- **An object of a class goes on as JSON** where a worker returns it, alone or
  inside a list or a record.

## The tokens of a call

A reply holds `input_tokens` and `output_tokens`, the counts the page shows for
the call. A loop of calls can then stop at a limit of its own:

```python
from lab import ModelError, call_model


def answer(question):
    used, text = 0, ""
    for _ in range(10):
        try:
            reply = call_model(f"{question}\n\nDraft:\n{text}", tier="small")
            text = reply.text
            used += reply.input_tokens + reply.output_tokens
        except ModelError as error:
            used += (error.input_tokens or 0) + (error.output_tokens or 0)
        if used > 20_000:
            break
    return text
```

- **The output count includes the model's thinking**, so a short text can have
  a large count.
- **A count is `None` where the provider reported none.** Zero would let a loop
  run past its limit. Adding `None` stops the loop with an error.
- **`ModelError` holds the same counts.** A reply cut off, empty or too long to
  pass on was used all the same. A provider that failed or took too long
  reports none, so its counts are `None`.
- **A call never sent has counts of 0.** An unknown tier and an empty prompt
  are two of those, and so is a `ModelError` a worker raises itself.
- **A loop needs a limit on its steps too.** A call that took too long can use
  tokens nobody reports.
- **The reply holds no cost in dollars.** Code that read one would depend on a
  provider's prices.

## The models

| Tier | Model, at low effort | Endpoint | Temperature | Simulated wait |
|---|---|---|---|---|
| `small` | GPT-OSS 120B | `coreweave/fp4` | 0 | 4 s, and 0.025 s per 1,000 characters of prompt |
| `large` | Mistral 5 Flash | `mistral/zdr` | the provider's | 7.5 s, and 0.005 s per 1,000 characters |

`MODELS` in `climb.lab.hosted` pins them, so a tier changes in one place.

- **The large model is clearly better on short context and cheap enough for
  many calls.** On 2026-12-24, over 50 questions on research reports, it found
  45 answers from ten passages and the small one 35. A thousand calls cost
  about $0.18 and $0.06. Gemini Helium found 49 at $3.81.
- **The large model stays at low effort.** At high effort 6 of 100 calls spent
  the whole output limit on thinking and returned nothing.
- **Mistral 5 Flash takes no temperature.** A request naming one would reach no
  endpoint, since the transport requires every parameter to be honoured.
- **OpenRouter lists both endpoints as keeping no prompts**, on 2026-12-24.
- **The model receives the worker's prompt alone.** The learner sees all that
  was sent, so no system message is added.
- **The wait is set so that about 9 in 10 replies arrive early.** At the average
  the clock would stop on half the calls. Of 20 calls to each tier, with
  prompts of 300 to 60,000 characters, 18 came within these figures. One prompt
  of 400,000 characters took 14.5 s on the small model and 3.4 s on the large.
- **A call has 60 seconds, its retries included, and 4,000 tokens for the
  thinking and the reply.** The retries wait 1, 3 and 8 seconds. An operation
  that reached its own limit would end with an error the code cannot catch.
- **An empty or cut-off reply fails the call.** Half an answer would otherwise
  read as a whole one.
- **An error is in the lab's own words, and the provider's go to the API's
  log.** They can hold details of the account.

## The credits

A loop in a worker's code can make thousands of calls. Each user has 10,000
credits for the calls of the last 24 hours, in real time, across all their labs.

| Credits for 1,000 tokens | Input | Output |
|---|---|---|
| `small` | 1 | 6 |
| `large` | 7 | 20 |

- **`MODELS` holds the rates, close to the ratios of the providers' prices.**
  They change with a decision and not with a price. On 2026-12-26 a credit cost
  the author at most $0.00003, so one user's 24 hours cost about $0.30.
- **A call is sent where the credits left cover its input.** The output can take
  them below zero. Reserving the longest reply would refuse calls the credits
  could probably pay for.
- **The input is estimated at four characters a token until the reply.** A call
  a restart cut short keeps that estimate, and so does a reply without counts.
- **A failed call costs the tokens the provider reported**, and nothing where it
  reported none.
- **A refused call raises `ModelError`, which says when it can be made.** It is
  not recorded and takes no simulated time.
- **The credits are added up from the recorded calls at each new one.** A stored
  balance could disagree with them. A lock for the user holds from that sum to
  the call's own record, so two labs cannot spend the same credits.
- **The sum takes the lab's calls alone.** The assistant of a sitting has a
  limit of its own.
- **No limit covers all users together.** The cost grows with their number, and
  an erased account starts again with all its credits. A limit on the whole
  server is needed before learners reach the lab.

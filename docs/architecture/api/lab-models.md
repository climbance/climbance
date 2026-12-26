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
- **No limit on spending exists yet.** The author alone reaches the lab. A limit
  is needed before a deployment switches the `lab` feature on.

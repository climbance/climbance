# Model calls

A function's panel in the [lab](README.md) lists the calls it made to a
model in the latest request. `web/src/lab/Calls.tsx` draws them.

- **The list stands above the inputs**, which can fill the panel. The function's
  own error stays first.
- **A line gives the tier, the simulated wait, the tokens and any state but
  answered.** The lab shows no dollars, as
  [Lab calls](../../../api/lab-calls.md#the-calls-a-page-sees) gives.
- **A working or a cancelled function shows its calls too.** It has returned
  nothing, so its calls are all there is to read.
- **An opened call loads its prompt and its reply**, and loads them again as
  the reply falls due. The request holds no texts.
- **A prompt reads exactly as it was sent.** A reply that parses as a JSON
  object or a list opens indented, with a press for the exact text. Any other
  reply reads as received. A code fence round JSON stays, since the function
  received it too.
- **The page recognises JSON by parsing the text.** A function has no way to
  declare that it wants JSON.
- **An input or an output that is a text holding JSON says so under it.** It
  would otherwise read as an object.
- **The strip gives the request's tokens by tier**, over the calls the page
  shows. It says "at least" where a call reported none.
- **An ended request takes tokens reported later.** A call outlives the request
  that was cancelled.
- **The page never says that a reply is wrong.** It has nothing to judge one by.

## Models on the diagram

A model is drawn under each function whose code can call it, one per tier. The
large model's symbol is larger. `web/src/lab/network.ts` draws it.

- **The saved code decides which models a function has.** A model appears once a
  saved call names its tier, before any request, and goes with the call. The
  engine stores no list of them, so each page showing the lab shows the same.
- **`web/src/lab/tiers.ts` reads the code in the page**, with the parser of the
  editor. The API parses no learner code. The parser recovers from a syntax
  error, so half-typed code is read too.
- **A call's tier is traced to the texts it can hold.** The trace follows an
  `if`/`else` expression, a variable's assignments, and a helper's default and
  arguments.
- **Any other tier shows both models.** An input's value, for example, exists
  only while the function runs. `call_model` used without a call shows both too.
- **A model on the diagram can be called, and may never be.** The trace ignores
  order and unused code. Hiding a model that is called would be the worse error.
- **A type checker was rejected.** Pyright is about as accurate and far larger.
  Requiring the tier in the call was rejected too, since a helper could then
  take no tier.
- **A function's room grows with its models.** The diagram moves as code is
  saved, and never during a request.
- **During a call the model is lit and its function is not**, since the function
  waits. The ring fills with the simulated wait, and stays full while the real
  reply is late.
- **A failed call leaves the model as it was.** The function can have handled
  the error, and its panel shows it.
- **A press on a model opens its function.** A model is no part of the system.
  The function's own button names the tiers for a screen reader.

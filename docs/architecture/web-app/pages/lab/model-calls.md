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

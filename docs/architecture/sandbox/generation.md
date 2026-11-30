# Generation in an AI task's run

The model gateway answers a component's `generate` call from one hosted model,
and stores each answer as a `ModelRecording`. A regrade of the same AI
attempt answers each call from those recordings. `README.md` gives the
gateway's channel and the local models that embed and rerank.
`../concepts/ai-task-grading.md` gives why a regrade must give the same score.

## The call

- **A component calls `gateway.generate(prompt, system="", max_tokens=1024)`
  and gets the text back.** The gateway refuses `max_tokens` outside 1 to
  4,096, and any argument that is not a string or an integer.
- **The AI task names the hosted model in `generation`**: model, effort,
  endpoint pin and temperature, stored as the `generation_` columns of
  `ai_tasks`. A task naming none refuses every `generate` call, so its
  component scores as though the call raised. The first retrieval tasks name
  none.
- **The gateway sends each call at the task's configuration, through the
  model router.** The call goes through `calls.ask`, so the call log holds it
  as it holds every model call the engine makes. The API reaches the router
  with `OPENROUTER_API_KEY`. An API without the key refuses a submission to a
  task naming a hosted model, with 503.
- **A call made while grading carries no `user_id`, so the daily call cap does
  not count it.** The cap is 50 calls a day, and one grading of a task that
  generates makes more. The token budget bounds a grading's calls instead.
- **The provider's token count, input and output together, is added to the
  case's cost and to its tokens.** The cost counts each text embedded and
  each document reranked as one input. The token budget reads the tokens.
- **The gateway passes a provider's error or timeout up, and the grading
  stores a fault, not a score.** A fault spends none of the sitting's hidden
  gradings, as `../api/ai-sitting.md` gives. A reply with no text, such as a
  refusal or one cut short, is a fault too.

## The recording

- **A `ModelRecording` stores one call: its request, its response, the
  tokens, and the call it names.** The request is the call's arguments as
  sorted, compact JSON, so the same call is always the same string. The record
  is a machine record, and its configuration is read off its call.
- **A recording belongs to an AI attempt or to a task's landing, exactly one
  of the two.** `ai_attempt_id` or `ai_task_id` names it, and the table
  refuses a row naming both or neither.
- **A regrade of an AI attempt answers each request from the attempt's
  recordings, in the order they were recorded, and calls no model.** Two
  identical requests in one grading may have been answered differently, so a
  replay hands back the first answer first. A request with no recording left
  is answered live and recorded. Such a request appears only if the run
  differs, which the fixed seed, case order and `PYTHONHASHSEED` prevent.
- **One attempt's recordings cover every run of its grading.** A hidden
  grading runs once whole and once per removed stage. A run with a stage
  removed sends other requests, so the run's own calls are recorded beside
  the whole run's.
- **The harness owns the replay, and the engine owns the store.** The
  harness's `Recorded` answers from the recordings it is handed, and hands
  each live answer to a callback. The published grader can therefore replay a
  recording kept in a file, with no store and no key.
- **An AI attempt's recordings are private log data.** The prompts in them are
  built by the learner's code. They and the calls they name are exported with
  the user's log and erased with it.

## The model

- **The hosted model is `deepseek/deepseek-v4.1-flash-1017`, pinned to
  `baidu/fp8`, at temperature 0 and effort `none`.** An extraction task names
  it in `generation`. The dated snapshot is pinned, so the model cannot change
  under the pin. Five candidates were graded on the extraction sample set's 60
  hidden cases. The content repository's `ai-tasks/extraction/README.md`
  holds each one's figures.
- **Each candidate passed the reference and failed the baseline.** The
  reference scored 0.981 to 1.0 against a bar of 0.9. The baseline scored
  0.25 to 0.32 and fell under three floors of four.
- **DeepSeek v4.1 flash was chosen for stable scores, the best reference and
  the fastest calls.** Each reference grading ran live three times, and its
  case scores did not move. The scores moved under `openai/gpt-oss-120b` and
  `google/gemma-4-26b-a4b-it`. Its reference scored 1.0 at 1.2 s a call,
  against 2.4 s for `google/gemma-4-31b-it`. The whole measurement cost
  $0.031 under it and $0.030 under that gemma, the cheapest stable model.
- **Effort is `none` because the model's default reasoning spent a 1,024
  token reply.** Every reply stopped at `length` with no text. A component's
  `max_tokens` counts reasoning tokens, so a reasoning model would leave a
  learner's call empty.
- **No candidate answered a repeated request with the same bytes every
  time.** The chosen model differed on 23 of 60. A regrade therefore replays
  its recordings, and never calls the model again.
- **A provider retiring the pinned model moves every task naming it to a new
  pin.** Each such task's reference and baseline components are regraded, and
  its bar and floors are set again. A task whose two components no longer
  fall on either side of the bar is retired. Stored attempts keep their
  scores, since their recordings still replay.
- **The published grader calls the same hosted model with the learner's own
  key.** Its scores are close to the engine's but not guaranteed identical,
  since a hosted model at temperature zero is not strictly deterministic.

## Deferred

- **Landing's recordings are designed and not yet wired.** The landing gate
  compares each live grading with its replay, and stores the recordings
  naming the task, as `../cli/ai-task-generation/landing-gate.md` gives. The
  first extraction tasks wire it through the server's SSH grading.


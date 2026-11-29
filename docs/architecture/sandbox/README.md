# Sandbox

The container a submission runs in, started by the broker for one run. The run
has no network, a read-only root filesystem, a non-root user and dropped
capabilities. Limits on memory, processes and time hold it.

## One run, a child per case

- **One container holds a whole run, and the entry process forks a child per
  case inside it.** No case observes another, as `../api/runner.md` requires. A
  container per case would pay a container's start once per case, where a fork
  costs far less.
- **The submission's image carries a Python interpreter and no engine code.**
  The broker sends the entry process's script with each run, as `python -c`, so
  the script always matches the deployed broker. The submitted code arrives on
  standard input, so a run mounts nothing.
- **Each case's child points its standard streams at `/dev/null` and returns
  its result to the entry process over a pipe.** The entry process prints one
  line per case on standard output. A solution's own prints therefore never
  reach the output the broker parses.
- **Each case's child holds an address-space limit under the container's memory
  limit, so a case that exhausts memory raises inside that child and fails
  alone.** Under the container's limit alone the host kills the whole
  container, which leaves every later case of the run unanswered.
- **Each case's child holds a process limit under the container's, for the same
  reason.** gVisor backs every process a case starts with a host process, so a
  case reaching the container's limit ends the sandbox itself. The process
  limit counts every process of a user, so the entry process sets it only where
  the broker marks the container as the run's alone.
- **Each case's child installs a seccomp filter that refuses every signal the
  child sends outside its own process group.** A solution that killed or
  stopped the entry process would end the run, and every later case would go
  unanswered. The filter also refuses tracing another process, reading or
  writing another process's memory, and aiming SIGIO at another process with
  `F_SETOWN`. Every process the solution starts inherits the filter. A user per
  case was rejected, since switching users needs a capability the container
  drops.
- **gVisor mounts a tmpfs over `/tmp` inside the container, so a solution
  writes there however read-only the root filesystem is.** That tmpfs is
  removed with the container, and what it holds counts against the container's
  memory limit.
- **A run's container holds one CPU.** A container with no CPU limit takes
  every core it can, which slows the API and Postgres beside it. A `solve` call
  is single-threaded, so the limit takes nothing a solution uses, and gVisor's
  own threads share the same quota.

## gVisor

- **The container runs under gVisor, a kernel written in user space that
  answers the container's system calls.** An exploit of the host's own kernel
  reaches gVisor first. The broker names the runtime as a constant.
- **gVisor answers a system call more slowly than the host's kernel does, and a
  verdict is wall clock against the cap.** So the canonicals are timed under
  gVisor, and a separating size found on the local subprocess is measured again
  there. Installing gVisor after that measurement would spend it twice. Under
  gVisor at the sitting's cap, the 50 served problems' canonicals ran all 506
  of their cases, and none took over a tenth of the cap.
- **A virtual machine per submission is deferred until the users reach the
  sign-up ceiling, 200, which `../api/sign-in.md` gives.** The paced sign-up
  bounds how many strangers can submit code before that point. gVisor's KVM
  platform needs `/dev/kvm`, which this server does not offer, so the step is
  a microVM service rather than a flag.
- **The sandbox moves to a server of its own at the same point.** An escape
  then crosses a network before it reaches Postgres.

## Model access in an AI task's run

The model gateway answers every model call an AI task's run makes. A regrade
of the same AI attempt must get the same response bytes for the same request
bytes, as `../concepts/ai-task-grading.md` requires. Embedding and reranking
are answered by local models. Generation is answered by a hosted model and
recorded.

- **The gateway is reached over the run's standard streams, and the container
  keeps `--network none`.** A component calls `gateway.embed` or
  `gateway.rerank`. The driver writes each call as a line on standard output,
  and reads the answer as a line on standard input. The harness answers the
  line outside the container, so no address inside the sandbox leads out.
- **An internal network holding only the gateway was rejected.** An AI run
  would need flags of its own, and the gateway would need a token per run to
  tell which attempt was calling. The published grader would also have to
  start a server.
- **The driver takes the run's streams from the component.** It keeps
  duplicates of both, points the component's standard output at standard
  error, and its standard input at `/dev/null`. A print of the component's
  own would otherwise land among the calls.
- **The broker relays an AI run's lines over one WebSocket**, as
  `../broker/README.md` gives. The harness's own launch runs the driver in a
  local subprocess and answers the same lines.
- **The gateway answers `embed` and `rerank` alone, each with strings, and
  refuses every other call.** The gateway also refuses a call over the token
  budget.
- **An AI run starts from the AI task image, with the submission's flags and
  `PYTHONHASHSEED` set.** `images/ai-task` builds the image on the
  submission's base image, so both runs use one interpreter. The image adds
  numpy, installed by hash, and no engine code.
- **The broker names the AI task image by the digest its build printed.** The
  `ai-task image` workflow builds the image for amd64 and arm64 and pushes it
  to ghcr, where the package is public. A rebuild moves nothing until a commit
  pins the new digest. The broker pulls the image when it starts, as it pulls
  the submission's.
- **A library the interface allows is added to `images/ai-task` when a task
  needs it.** A vector index waits for the first retrieval task that uses
  one.

### Embedding and reranking: local models

- **The gateway embeds and reranks with pinned local models on the server.**
  Each model is pinned by a hash over every file of its snapshot, the
  tokenizer's among them, and the runtime by its version. A model whose files
  hash otherwise refuses to load. The AI task's model configuration stores
  the pins. The weights are in the model server's image, so no download
  happens at run time.
- **The local models run in a process of their own, on Python 3.14.**
  onnxruntime has no wheels for 3.15, which the engine runs on. `python -m
  climb_harness.local` serves the two models over HTTP, and the API's gateway
  reaches it through `RemoteModels`. The published grader imports the models
  directly, through the harness's `local` extra.
- **On the server, the model process is the `models` service, from the image
  `images/models` builds.** The image installs the runtime by hash, then
  downloads the weights and checks them against the pins, so a moved
  snapshot fails the build. The service joins one internal network with the
  API alone, and reaches no hub. Compose names the image by digest, as the
  broker names the AI task's image.
- **The first pins are `BAAI/bge-small-en-v1.5` and
  `Xenova/ms-marco-MiniLM-L-6-v2` under fastembed 0.9.1.** A component that
  embeds, then reranks, scored the test retrieval task through the gateway,
  and its regrade was identical. The first retrieval task may pin others.
- **The response depends on the request alone.** The gateway does not batch
  requests from several cases, and runs at a fixed thread count. Measured on
  the author's laptop, `BAAI/bge-small-en-v1.5` under fastembed 0.4.2 gave the
  same bytes for 400 texts at batch sizes 1 and 32, and at 1 and 4 threads.
  The 400 texts took 8.6 s at one thread.
- **A local embedding is recomputed and never stored.** A hosted embedder
  would have to be recorded like generation. One grading embeds the whole
  corpus, thousands of chunks at about 6 KB of vector each, so every AI
  attempt would store tens of megabytes.
- **A retrieval task with no generation call is reproduced exactly by the
  published grader**, with no key and no provider. The grader needs the
  gateway's image digest and the same CPU family. Two CPU instruction sets can
  round a sum differently, so the stored scores are the server's. Moving the
  gateway to another server is a change to the model access, so every landed
  task's reference component is regraded.
- **The gateway counts embedding and reranking tokens with the model's own
  tokenizer**, so the budget is applied exactly on every regrade.

### Generation: a hosted model, recorded

- **The gateway sends each generation call to one hosted model at temperature
  zero, pinned to one endpoint through the model router.** The AI task's model
  configuration names the model and the pin.
- **The gateway stores each call's request bytes, response bytes and the
  provider's token count, keyed to the AI attempt.** A `ModelRecording` stores
  one call. The token budget reads the stored count.
- **A regrade of the same AI attempt answers each request from the attempt's
  recordings, byte for byte, and calls no model.** A request with no recording
  is answered live and recorded. Such a request appears only if the run
  differs, which the harness's fixed seed, case order and `PYTHONHASHSEED`
  prevent.
- **Landing records the reference component's and the baseline component's
  calls, keyed to the task.** The landing check that two gradings give
  identical scores compares the live grading with its replay.
- **A provider's error or timeout fails the grading as a run fault, not as a
  score.** A failed grading does not count against the sitting's hidden
  gradings.
- **A provider retiring the pinned model moves every task naming it to a new
  pin.** Each such task's reference and baseline components are regraded, and
  its bar and floors are set again. A task whose two components no longer
  fall on either side of the bar is retired. Stored attempts keep their
  scores, since their recordings still replay.
- **An AI attempt's recordings are private log data.** The prompts in them are
  built by the learner's code. They are exported with the user's log and
  erased with it.
- **The published grader calls the same hosted model with the learner's own
  key.** Its scores are close to the engine's but not guaranteed identical,
  since a hosted model at temperature zero is not strictly deterministic.

### Rejected options

- **A local generative model was rejected for the server it would run on.**
  Greedy decoding on the author's laptop, CPU only, with llama-cpp-python
  0.3.16, gave byte-identical output across runs and at 1, 2 and 4 threads.
  Qwen2.5 1.5B Instruct decoded about 11 tokens a second at 2 threads, and
  Qwen2.5 7B Instruct about 4.7. The 7B model's 4.7 GB of weights exceed the
  server's 4 GB of memory.
- **At those speeds one grading takes hours.** A grading of 200 hidden cases,
  three calls each and 150 output tokens per call, decodes about 90,000
  tokens: about 2.5 hours on the 1.5B model. A 1.5B model is also too weak at
  tool use for a learner to practise the pattern rather than the model's
  faults.
- **A grading server of its own was rejected for its cost.** A CPU machine
  large enough for a 7B model still takes hours per grading, and a GPU server
  costs a fixed monthly price before any learner arrives.
- **Recordings made in advance were rejected.** A recording made before
  grading answers only requests made before. A learner's component chooses its
  own chunks, queries and prompts, so most of its requests would have no
  recording, and a correct component would fail.

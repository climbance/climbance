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

The model gateway answers every model call an AI task's run makes. The same
request must get the same response bytes, as `../concepts/ai-task-grading.md`
requires.

- **The gateway answers from a pinned local model running on the server.** The
  model is named by the hash of its weights and the runtime by its version.
  The hash and the version are stored in the AI task's model configuration.
  The weights are in the gateway's image, so the gateway reaches no network
  either.
- **Recorded responses were rejected.** A recording answers only a request made
  before. A learner's component chooses its own chunks, queries and prompts, so
  most of its requests were never recorded. The gateway could only refuse such
  a request, which fails a correct component.
- **A hosted model behind a cache was rejected too.** The cache would send each
  unseen request to a provider and replay the stored response afterwards. The
  published grader could not reproduce a score without the engine's cache. A
  provider retiring the model would leave every later request unanswerable by
  the model the bar was set against.
- **The response depends on the request alone.** The gateway does not batch
  requests from several cases, and runs at a fixed thread count. Measured on
  the author's laptop, `BAAI/bge-small-en-v1.5` under fastembed 0.4.2 gave the
  same bytes for 400 texts at batch sizes 1 and 32, and at 1 and 4 threads.
  The 400 texts took 8.6 s at one thread.
- **The gateway counts tokens with the model's own tokenizer**, so the token
  budget is applied exactly on every regrade.
- **Identical bytes hold on one machine and one build.** Two CPU instruction
  sets can round a sum differently. The stored scores are the server's. The
  published grader reproduces them on the same image digest and the same CPU
  family. Moving the gateway to another server is a change to the model
  access, so every landed task's reference component is regraded.
- **The first model access serves embedding and reranking**, the calls the
  retrieval interface makes. Which embedder and reranker it pins is the first
  retrieval task's choice. Until a generative model is served, a retrieval
  component rewrites a query without a model.
- **A generative model is deferred to the first task that needs one.** The
  server's measured decoding speed decides whether that model also runs
  locally.

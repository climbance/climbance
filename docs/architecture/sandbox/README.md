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

## A lab session

- **A lab session's container has a submission's flags, the AI run's image
  and a lower CPU priority.** The image holds numpy, which runs one thread
  since the container has one CPU.
- **The entry process loads every worker itself and forks no child per
  operation.** Under gVisor a fresh process made a short lookup about 30 times
  slower, which would distort the duration. `../api/lab-sessions.md` gives what
  a worker can then do to its session.

## Model access in an AI run

An AI run is the harness's driver running one component in a container the
broker starts. The model gateway answers every model call the run makes.

- **The gateway is reached over the run's standard streams, and the container
  keeps `--network none`.** A component calls `gateway.embed`,
  `gateway.rerank` or `gateway.generate`. The driver writes each call as a
  line on standard output, and reads the answer as a line on standard input.
  The harness answers the line outside the container, so no address inside
  the sandbox leads out.
- **An internal network holding only the gateway was rejected.** An AI run
  would need flags of its own, and the gateway would need a token per run to
  tell which run was calling. The harness's own launch would also have to
  start a server.
- **The driver takes the run's streams from the component.** It keeps
  duplicates of both, points the component's standard output at standard
  error, and its standard input at `/dev/null`. A print of the component's
  own would otherwise land among the calls.
- **The broker relays an AI run's lines over one WebSocket**, as
  `../broker/README.md` gives. The harness's own launch runs the driver in a
  local subprocess and answers the same lines.
- **The gateway answers `embed` and `rerank` from the models its caller
  passes, and `generate` from the generator its caller passes.** The gateway
  refuses every other call. A gateway handed no models refuses `embed` and
  `rerank`, and a gateway handed no generator refuses `generate`.
- **A component calls `gateway.generate(prompt, system="", max_tokens=1024)`
  and gets the text back.** The gateway refuses `max_tokens` outside 1 to
  4,096, and any argument that is not a string or an integer.
- **Each reply carries the tokens the call spent.** The models count an
  `embed` or a `rerank` call's tokens with their own tokenizers. The generator
  reports a `generate` call's tokens, input and output together. The driver
  adds each reply's tokens to the line of the case that made the call.
- **An AI run starts from an image of its own, with the submission's flags
  and `PYTHONHASHSEED` set.** `images/ai-task` builds the image on the
  submission's base image, so both runs use one interpreter. The image adds
  numpy and Pydantic, installed by hash, and no engine code.
- **The broker names the AI run's image by the digest its build printed.**
  The `ai-task image` workflow builds the image for amd64 and arm64 and
  pushes it to ghcr, where the package is public. A rebuild moves nothing
  until a commit pins the new digest. The broker pulls the image when it
  starts, as it pulls the submission's.

### Generation's recordings

- **The harness's `Recorded` answers a `generate` request from the recordings
  its caller hands it, and calls the generator for a request no recording
  answers.** A recording is one request and its response. A hosted model at
  temperature zero is not strictly deterministic, so a caller replays a
  run's recordings to give a second run the same responses.
- **A request is the call's arguments as sorted, compact JSON**, so the same
  call is always the same string.
- **`Recorded` answers identical requests in the order their answers were
  recorded.** Two identical requests in one run may have been answered
  differently, so a replay hands back the first answer first.
- **`Recorded` hands each live answer to its caller's callback, and stores
  nothing itself.** The caller chooses where a recording is kept, so the
  harness replays a recording kept in a file with no store.

# Broker

A submission runs in a container the broker starts, and the API reaches no
container runtime. The image, the flags and the limits are fixed in the
broker's source. No field of a request names an image, a mount or a capability.

## Holding the socket

- **An API holding the container runtime's socket would turn its own compromise
  into a root shell on the server.** A request to that socket can start a
  privileged container with the host's filesystem mounted into it, and the API
  is the process running whatever a signed-in person submits.
- **The broker starts a container with the docker CLI, and the fixed flags are
  one argument list in the broker's source.** The request reaches the entry
  process on standard input through `docker run -i`. Docker's HTTP API needs a
  hijacked connection to write a container's standard input, and the Docker SDK
  for Python is untyped.
- **The broker names the submission's image by digest, and pulls that image
  when it starts.** A tag moves under the run a stored verdict was measured by.
  The host's daemon carries out the pull on the broker's behalf, since the
  broker's own network leads nowhere outside.
- **The broker runs from the engine's image, under a command of its own.** An
  import contract keeps the broker's module from importing the rest of the
  package, so the process holding the socket loads no engine code. A second
  image would add a second digest to every deploy.
- **The broker runs as a non-root user in the host's `docker` group.** That
  group already controls the host through the socket, so running the broker as
  root would add only write access inside the broker's own container. The
  group's id differs between servers, so the server writes it into the secrets
  file and compose reads it from there.
- **The API reaches the broker over HTTP, on a compose network that only the
  API and the broker join.** Caddy and Postgres cannot open a connection to the
  broker. A shared token was rejected, since the separate network guards the
  broker with no secret to rotate.
- **A submission runs in the local subprocess wherever no broker is
  configured.** gVisor runs only on Linux, so a sitting on the author's laptop
  uses the subprocess. The broker's own tests run where Docker and gVisor are
  installed.

## Admitting a run

- **Submissions run one at a time, in a slot of their own.** A verdict is
  wall clock against the cap, so a submission running beside another measures
  the contention between them. The broker is one process, so the limit holds
  however many API workers there are, where a limit inside the API would hold
  only within one worker.
- **A submission waiting for the broker is refused once the wait passes a
  bound.** A submission that waits without a bound looks to the user like a
  sandbox that hung. The wait changes no verdict, since the cap is measured in
  the child around the `solve` call.
- **A run exceeding its output bound is stopped by container name.** The
  broker reports a fault. At the wall-clock deadline it preserves complete
  case results and reports timeout for outstanding cases.

## Relaying an AI run

- **An AI run is one WebSocket, `/ai-run`, from the runner to the broker.**
  The first message is the driver's header. The broker writes each later
  message to the container's standard input, and sends each line of its
  standard output back. The last message names how the run ended.
- **The broker answers no model call.** The gateway at the runner's end
  answers each call line, so the process holding the socket holds no model
  and no provider key.
- **An AI run is admitted to the submission's slot.** The two share the
  server's cores, so an AI run beside a submission would move the submission's
  wall clock.
- **A caller that disconnects ends its AI run at once.** The broker stops the
  container and frees the slot. A driver waiting for a reply writes nothing, so
  the broker watches the connection beside the driver's output. A caller that
  left while waiting for the slot starts no container.
- **An AI run is bounded by the harness's cap and the container's start**,
  and by the bytes the driver writes. Past either bound the broker kills the
  container by name, as for a submission.

## Relaying a lab session

- **A lab session is one WebSocket, `/lab-run`, relayed as an AI run is.** The
  first message carries the workers' code. `../api/lab-sessions.md` gives the
  lines.
- **Lab sessions have four slots of their own.** A session opens before its
  worker's inputs arrive, and under one shared slot every submission would wait
  meanwhile. A session that finds every slot taken waits, and is refused past
  the same bound as a submission.
- **The number of slots bounds the memory, 2 GiB for four sessions at their
  limit.** A session waiting for a model takes memory and almost no processor
  time, so one slot made every lab wait for the others' models. Four is a
  starting number. The memory of a waiting session under gVisor is measured
  before the lab opens to learners.
- **A lab session gets a lower CPU priority than a submission.** The two can
  run together and share the server's cores, which can move a submission's wall
  clock. The effect on verdicts is not measured yet. It is measured before the
  lab opens to learners, and a lab that changes verdicts moves to a server of
  its own.
- **The caller ends a lab session by closing the connection.** The broker also
  ends a session open for over 330 seconds past its container's start, so no
  caller holds the slot for good. That is above the 300 seconds the lab gives
  one operation, which can wait for a model with its sandbox open.

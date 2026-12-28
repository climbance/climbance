# Lab sessions

How the workers of a [lab](lab.md) are run in a sandbox: `climb.lab.session`.

## A session of workers

A session runs a set of workers in one sandbox. A worker is a piece of Python
the learner wrote, and an operation is one worker's work on one set of inputs.

- **A session knows workers by name and nothing of the system they belong
  to.** A worker's errors say its name, and an id would tell the learner
  nothing. The caller chooses the workers, the order of the operations and each
  operation's inputs. A system can then change shape with no change here.
- **The caller ends the session.** Closing it stops the process and frees the
  broker's slot.
- **A worker's code defines a function called `run`, whose parameters are the
  worker's named inputs.** Code without `run` answers an error that says so.
  [Lab code](lab-code.md#the-name-of-a-worker) gives the reason.
- **Every worker is loaded once, in one process.** A worker's globals
  last until the session ends. A process per worker was rejected for
  now, since the workers of one session belong to one learner. A worker that
  interferes with another misleads only its own author.
- **A duration is the elapsed time of the worker's function alone.** Loading
  the code, starting the container, encoding the output, relaying it and
  waiting for a model are left out. The session answers milliseconds, and the
  conversion to simulated time belongs to the code that runs a system.
- **An operation answers its output or an error.** The output has to be JSON
  under 1 MiB. An exception answers its traceback over the worker's own lines,
  and the session goes on.
- **An operation whose code runs for more than 5 seconds answers an error, and
  the session goes on.** The entry process interrupts the worker. A worker that
  ignores the interruption is stopped with its process, which ends the session.
- **A worker that exits or exhausts the memory ends the session.** The
  operation answers an error naming the worker.
- **A session runs through the broker where its caller names one, and in a
  local subprocess otherwise.** The entry process is the same, so a
  worker answers the same output in each.

The entry process reads one JSON line at a time and answers each with one line:

```text
→ {"workers": {"<name>": "<code>"}, "limit_ms": 5000}
← {"ready": true}
← {"inputs": ["<parameter>"], "optional": []} or {"error": "..."}, a line per worker
→ {"worker": "<name>", "inputs": {"<parameter>": ...}}
← {"call": {"prompt": "...", "tier": "small", "expects": null}, "elapsed_ms": 0.4}, for each call to a model
→ {"text": "...", "input_tokens": 9, "output_tokens": 4}, with "failed" where it did
← {"checked": null, "elapsed_ms": 0.6}, or why a reply did not match its class
← {"output": ..., "elapsed_ms": 1.2} or {"error": "...", "elapsed_ms": 1.2}
```

`call` is a worker's [call to a model](lab-models.md).

# AI engineering terms

Words this project gives its own meaning for the patterns of the AI
Engineering module, and for a run under the harness. Every file in
`docs/architecture/` uses them without redefining them.

## Patterns

- **Pattern**: one way of building a system on a fixed model, such as
  retrieval or tool use. Each pattern is one topic of the `ai-eng` module, and
  `content/modules/ai-eng/CLAUDE.md` lists the thirteen.

## The harness and an AI run

- **Harness**: the code in `packages/harness` that runs an AI component on a
  set of cases and scores it.
- **AI component** (component): the code the harness runs, written to one of
  the harness's interfaces. Distinct from a component of `model.toml`, which
  is a part of a container.
- **AI run**: one execution of an AI component by the driver, in a container
  the broker starts or in the harness's local subprocess.
- **Driver**: the entry process of an AI run, which feeds the AI component
  its dataset and each case's input.
- **Model gateway**: the harness's end of an AI run. It answers each model
  call the driver writes on its standard output, and is the only thing the
  sandbox reaches.

## Systems and lab sessions

- **System**: lab workers and the connections between them, with named inputs
  and one output.
- **Connection**: the delivery of a system input, or of one worker's output, to
  a named input of a worker.
- **Lab worker** (worker): the part of a system that takes inputs and returns an
  output. Every worker today is a function.
- **Function**: a lab worker that is learner-written Python. Its code
  defines `run`, whose parameters are its inputs.
- **Applied code**: the code of a lab worker that requests run.
- **Worker's draft**: a lab worker's code as the learner types it, which runs
  once it is [applied](../../api/lab-code.md). Distinct from a problem's draft
  and from a challenge offered to the author alone.

## Operations and time

- **Idle** (idle worker): a lab worker a request leaves out, since a required
  input of it, or of a worker it receives from, has no connection.
- **Operation**: one lab worker's work on one request or input.
- **Lab session**: a set of lab workers loaded in one sandbox, running one
  operation at a time until the caller ends it.
- **Trace**: the record of one operation: its worker, revision, inputs, output
  or error, and simulated duration.
- **Revision**: a fixed version of one system, named by a hash of its code and
  connections. A request creates one when it runs an edited system.
- **Worker's revision**: one code a lab worker had
  [applied](../../api/lab-code.md#the-revisions-of-a-worker), numbered from 1
  for each worker. Versions lists them in the lab.
- **Simulated time**: the lab's own clock. One millisecond of a worker's
  execution takes one simulated second, and so does one delivery.
- **Delivery**: one value on its way to one input of a worker, or to the
  answer.

## Scenarios

- **Scenario**: what a lab starts from: a first system, its sample inputs, a
  title, a description and, on a challenge, a goal.
- **Challenge**: a scenario with a goal to reach, seeded from `content/`.
- **Challenge requirement** (the lab's requirement): one condition a system
  has to meet to reach the goal. Distinct from a card's requirement.
- **Challenge case**: inputs for a challenge's system and the answer expected
  for them. Distinct from a problem's test case.
- **Check** (lab check): one run of a challenge's ten cases through a lab's
  system. It ends as passed, failed or without a verdict. Distinct from a
  spaced check and from the module check.
- **Open lab**: a scenario with no goal, for free experiments.

## The lab's models

- **Tier** (model tier): `small` or `large`, the choice of model a worker's
  code names in each call.
- **Credit**: the unit a call to a model is charged in, by its tier and its
  tokens. [The lab's models](../../api/lab-models.md#the-credits) have a limit.
- **Due**: the simulated moment a model's reply reaches the lab, set as the
  call is sent.

## Planned

The lab's terms. [ADR 0003](../../decisions/0003-run-replay.md) gives how the
lab's history is recorded.

- **World**: the simulated environment supplying a lab with data, resources
  and projects.
- **Lab**: one saved facility in the world, with its systems, saved data and
  one continuous history. The learner builds systems in it, edits their code
  and inspects the results. A learner can own several labs.
- **Lab runtime**: the server process that executes lab work independently of
  the API. Distinct from a lab worker.
- **Verification report**: the record of one check of a system against a
  project's requirements. Distinct from a `Verification`, which executes a
  solution against a problem's cases.

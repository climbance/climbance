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

# AI engineering terms

Words this project gives its own meaning for the practice of the AI
Engineering module beyond its questions, and for a run under the harness.
Every file in `docs/architecture/` uses them without redefining them.

## Patterns and drills

- **Pattern**: one way of building a system on a fixed model, such as
  retrieval or tool use. Each pattern is one topic of the `ai-eng` module, and
  `content/modules/ai-eng/CLAUDE.md` lists the thirteen.
- **AI drill**: one kind of practice on one pattern, answered in a minute or
  two on the phone, by a tap, a choice or a number, with no code typed.
- **Activity kind**: the shape an AI drill takes, such as spotting a flaw or
  reading an agent's trace. Named apart from a template's form, which is a
  different thing.
- **Drill item**: one AI drill as a queue serves it: an artefact, clean or
  carrying one variant, its key and the witness run proving the key.
  `../../content-repo/ai-drills.md` gives each kind's record.
- **Variant**: a copy of a drill's clean artefact with one planted fault,
  written by the author beside the clean artefact.
- **Scripted environment**: code offering an agent tools whose results depend
  only on their arguments and its state, and a goal predicate over the final
  state. A trace is replayed against one.
- **Witness run**: the run proving a drill item's key: the clean artefact and
  the faulty one on the same input, or each option measured on the same set.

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

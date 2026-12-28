# Challenge cases

A [challenge](challenges.md) has ten cases, each with inputs for its system and
the answer expected for them. `src/climb/lab/scoring.py` decides whether an
answer is right.

**Planned:** a check that sends the cases through the user's system. It passes
with nine right cases, since a model can answer differently on each run. A
system that is right 95% of the time passes 91% of such checks, and would pass
60% if all ten had to be right.

## The file

`cases.toml` lies beside `challenge.toml` in the challenge's folder:

```toml
[inputs]                      # the inputs every case shares
note = { file = "note.md" }

[[cases]]
inputs = { question = "How deep is the water in the tank?" }
fields.value = { text = ["2.4 m", "2.4 metres"] }
fields.quote = { quote_from = "note", fact = "2.4 m" }

[[cases]]
inputs = { question = "Who painted the tank?" }
fields.value = { null = true }
fields.quote = { null = true }
```

- **A case gives a rule for each field of the answer.** A case with
  `answer = { … }` in place of `fields` expects one value.
- **A case gives a value for every input of the system.** An input is written as
  in `challenge.toml`, so it can name a file.

## The rules

| Rule | The answer passes when |
|---|---|
| `text` | It equals one of the texts listed |
| `number` | It is within `within` of the number, alone or with one of `units` |
| `quote_from`, `fact` | It is part of that input, holds the fact, in 200 characters |
| `null` | It is null |

- **The whole value is compared.** A search inside it would accept a copy of the
  whole source, a list of every value, or 17.3 for 7.3.
- **Marks a model adds or changes are ignored**: markdown, spacing, the kind of
  dash or quote mark, capitals and a last full stop.
- **A `text` rule lists the other wordings of its answer.** In the trials of
  2026-12-28 the source's own words alone would have refused 15 of 146 right
  answers.
- **A number is given exactly, and `within` covers the rounding.** A rounded
  number would move the difference allowed to one side.
- **A missing field is not null.** A function that returns nothing would
  otherwise pass every case that expects null.
- **No model judges an answer.** A model costs credits and can change its
  verdict between two runs.
- **The rules made no mistake on 2,482 answers in those trials**, 161 of them
  made to test the rules. The wordings were listed after reading the answers, so
  a new question can still meet one that its list lacks.

## What a requirement judges

Each requirement in `challenge.toml` names one thing:

| Key | Judges |
|---|---|
| `judges = "value"` | The field `value`, or any other field by its name |
| `judges = "answer"` | The whole answer, where a case has no fields |
| `judges = "null"` | Every null that a case expects |
| `large_model_cases = 5` | How many cases may call the large model |

- **A miss counts under one requirement**: that of the field, or the one about
  null where null was expected.
- **No answer misses every requirement of its case.** An output too long to be
  kept whole counts as no answer.

## What the seed refuses

- **A number of cases other than ten.** Only a draft can have no cases.
- **A case whose inputs are not exactly the system's.**
- **An expected answer that fails its own rule**, such as a fact that the quoted
  input does not hold.
- **A field that no requirement judges, a requirement that judges nothing, and
  two that judge the same.**

No route sends the cases or what a requirement judges. The page shows the
text of each requirement alone.

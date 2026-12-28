# Challenges

The lab's challenges are authored in `content/challenges/` and seeded into the
`lab_challenges` table. A challenge is a [scenario](../api/lab.md#scenarios)
with a goal. The engine's one scenario of its own is the open lab.

## The files

A challenge is one folder, and the folder's name is its slug.

```text
content/challenges/<slug>/
  challenge.toml   the title, the goal, its requirements, the inputs and the connections
  cases.toml       the cases of its check
  splitter.py      the code of the function splitter
  report.md        a sample that is too long for the TOML
```

```toml
title = "…"
description = "…"
goal = "…"
requirements = [{ text = "…", judges = "value" }, { text = "…", judges = "null" }]
draft = true          # optional
output = "splitter"   # optional: the function whose output is the answer

[inputs]
report = { file = "report.md" }

[[connections]]
source = "report"
worker = "splitter"
input = "report"
```

- **The goal is one sentence, and one to five requirements say what it takes.**
  Each requirement is one condition, so that a check can count the cases that
  missed it.
- **[The cases](challenge-cases.md) and what each requirement judges** decide
  whether a system reached the goal. A draft can lack both, and its requirements
  are then plain texts.
- **A slug names one challenge for good**, since a lab stores the slug it
  started from. The slug `open-lab` is refused.
- **A file's name is the function's name on the canvas.** The code in it
  defines `run`, as [all lab code
  does](../api/lab-code.md#the-name-of-a-worker).
- **Parts are named by name.** The engine mints an id for each part when it
  copies a challenge into a lab.
- **An input is its sample, or the file holding the sample.** A `.md` or `.txt`
  file is read as text, without the line break that ends it. A `.json` file is
  read as JSON, which can hold a null where TOML cannot.
- **An unknown field and an unread file are refused**, since either can be a
  misspelled name. Names starting with a dot or an underscore are skipped.

## The order

`content/challenges/order.toml` lists the slugs in the order the
[start screen](../web-app/pages/lab/start.md) shows them, the first being the
one it suggests to a new user.

```toml
order = ["<slug>", "<slug>"]
```

- **One list holds the order**, since a number in each challenge would mean
  renumbering at every insertion.
- **A challenge the list leaves out is refused.** A list naming a slug twice, or
  one with no folder, refuses the whole source.

## The seed

`just seed-challenges` seeds the whole folder into the store `DATABASE_URL`
names. It prints a summary, and exits with 1 when a challenge was refused.

- **A challenge can start
  [unfinished](../api/lab-requests.md#an-unfinished-system)**, also with its
  inputs alone. The learner then builds the system.
- **A connection to an input the code lacks is refused.** A request ignores such
  a connection, but in a file it is a misspelled name.
- **The seed checks a challenge's system.** The check loads the
  functions in a local subprocess and calls none of them. The inputs it finds
  are stored with the challenge, and each lab copies them.
- **A refused challenge is reported with its reason, and the others are
  seeded.** The stored version of a refused challenge stays.
- **A challenge whose folder is gone is retired.** Nobody can start it, and the
  labs it started keep its title and goal. A folder that comes back is offered
  again.
- **A source with no challenge in it is refused**, so that a wrong path retires
  nothing.
- **A lab keeps the system it was created with.** A corrected title, goal
  or requirement reaches the labs already started.
- **The system and the samples are stored as JSON in the challenge's row.** No
  record refers to a part of a challenge.

## What a user can start

- **`GET /api/lab/scenarios` lists the challenges in their order, then the
  open lab.** It answers the id, the type, the title, the description, the
  goal and the requirements of each, and whether it is a draft. It leaves out
  the system, the cases and what each requirement judges.
- **A draft is listed for the author alone**, and nobody else can start it.
- **A store with no challenge offers the open lab alone.**

# The background run

How `run.py` takes one subtopic from queued to live in prod. Each box is one
headless session, except the steps marked as code. A box runs `claude -p` on
the model it names, or `codex exec` where its role's flag says `codex`. `SKILL.md`
`## Running in the background` gives the details, and
`docs/authoring/concepts.md` `## Stages` gives the rules the run follows.

Redraw this file in the same commit as a change to the order of the steps, to
the model a step runs on, to the stopping rule, or to what reaches the author.

```
 run.py --level N --jobs 1 --only <subs>
 │  merges main into py-auto first
 │  starts a subtopic once every subtopic it needs is merged into py-auto
 │  one git worktree and one branch per subtopic, cut from py-auto,
 │  both removed once the subtopic merges
 ▼
┌──────────────────────────── one subtopic ───────────────────────────────┐
│                                                                         │
│  STAGE 1: concepts        STAGE 2: lessons         STAGE 3: questions   │
│  ┌──────────────┐         ┌──────────────┐         ┌──────────────┐     │
│  │ write (Opus) │         │ write (Opus) │         │ write (Opus) │     │
│  └──────┬───────┘         └──────┬───────┘         └──────┬───────┘     │
│         │ module check           │ module check           │ check       │
│         │                        │                        ▼             │
│         │                        │                 ┌──────────────┐     │
│         │                        │                 │ solver       │     │
│         │                        │                 │ blind (Opus) │     │
│         │                        │                 │ form (Haiku) │     │
│         │                        │                 └──────┬───────┘     │
│         ▼                        ▼                        ▼             │
│     ┌────────────────────── review loop ─────────────────────────┐      │
│     │                                                            │      │
│     │  review (Opus): full, at most 2; then on the last diff     │      │
│     │     │                                                      │      │
│     │     ▼                                                      │      │
│     │  confirm (code): re-run the reviewer's cases.              │      │
│     │     A WRONG whose case fails becomes a DEFECT.             │      │
│     │     │                                                      │      │
│     │     ▼                                                      │      │
│     │  fix: Haiku in stages 1-2, Sonnet in stage 3,              │      │
│     │     then the module check                                  │      │
│     │     │                                                      │      │
│     │     └── review every substantive fix on its diff           │      │
│     └────────────────────────────────────────────────────────────┘      │
│                                                                         │
│  ┌───────────────┐     ┌───────────────────┐     ┌───────────────────┐  │
│  │ digest        │ ──► │ decide (Opus)     │ ──► │ diff review loop  │  │
│  │ (Sonnet)      │     │ fresh session;    │     │ (Opus, then a     │  │
│  │ "For you":    │     │ answers each      │     │ Sonnet fix that   │  │
│  │ up to 3       │     │ question; tries a │     │ also decides)     │  │
│  │ questions     │     │ fix inside the    │     │ same stop rule    │  │
│  └───────────────┘     │ subtopic first    │     └─────────┬─────────┘  │
│                        └───────────────────┘               │            │
│        digest: "For you" = what is left, "Decided" = log   │            │
│                                                            ▼            │
│     commit the module and the fetched library/ sources on the branch,   │
│     merge into py-auto if it checks; py-auto's library/ wins a conflict │
└─────────────────────────────────────────────────┬───────────────────────┘
                                                  │
                    ┌─────────────────────────────┴──────────────────────┐
                    │ THE AUTHOR                                         │
                    │  reads "For you": usually Nothing, or a change to  │
                    │  rules or the baseline, one retiring a released    │
                    │  question, or a concept moving into a released     │
                    │  level                                             │
                    │  says when to release                              │
                    └─────────────────────────────┬──────────────────────┘
                                                  ▼
                    ┌────────────────────────────────────────────────────┐
                    │ run.py --release (code)                            │
                    │  merge py-auto into main, seed locally, seed prod  │
                    │  through the tunnel, commit STATUS.md, push main   │
                    └────────────────────────────────────────────────────┘
```

`run.py --relevel` is a second path, over every written subtopic at once:

```
 assess (Opus): every claim, one table → proposed.json
        │
        ▼
 verify (Opus, fresh): agree or drop each move → verified.json
        │  only agreed moves go on
        ▼
 per subtopic with moves, on a branch of its own:
   apply (Opus) → module check → diff review loop → merge into py-auto
        │
        ▼
 run.py --release
```

- Each stage runs at most two full reviews. Later rounds review the last
  fix's diff. A review with no findings closes the stage. Spelling and
  formatting corrections may close after the check. Every substantive fix
  goes to a second reader until round four; after it, a diff review with no
  WRONG closes the stage once its fix passes the check.
- A session fetching a source not yet in the library writes it into the
  subtopic's worktree, under `library/<source>/<fetched_on>/`. The subtopic's
  commit holds it, so the source reaches `py-auto`, then `main`, with the
  concepts citing it.
- The module check, the confirmation of WRONG findings, the merges, the
  release and the resume from `state.json` are code, and no model runs them.

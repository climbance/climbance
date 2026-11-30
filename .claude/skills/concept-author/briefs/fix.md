Be the fixer of SKILL.md for stage {stage}: apply the review {report} in place.

- Apply each fix a session decides alone, as concepts.md `## Stages` lists, including a claim reworded or narrowed where the review found it false and its fix makes it true.
- A finding the author decides first leaves the files unchanged: a claim reworded for another reason, a scope the reviewer and the writer dispute, a claim fix a diff review disputes again, and a change to rules.md, concepts.md, a skill or the engine.
- A rule 15 finding names a new task: write the question anew around that task, and compare it with its section yourself, and hold the new task to the module's `CLAUDE.md`.
- A fix keeps what a question asks: an ambiguity is fixed by stating the premise it lacks, never by turning the question into another kind of task, such as a calculation. Where the module's `CLAUDE.md` bounds a question's premises, a question at that bound is written anew around the plain case instead of taking another clause.
- Append to {scratch}/decisions.md, under the heading `## Stage {stage}`, a line naming the review, then one bullet per finding: what you applied, or why you did not. Write each question for the author as a bullet of its own, opening with `OPEN scope:`, `OPEN claim:` or `OPEN engine:`, then what it would change and your recommendation. A scope deferred to a later level opens with `DEFERRED:` and is no question.

End when the module check reports 0 errors. Inspect all module edits from
this pass, including new files and repairs made for the check. Only if every
edit corrects spelling or formatting and preserves meaning and behaviour,
write a one-line description of those corrections to {cosmetic}. Leave that
file absent for any other fix so a second reader reviews the diff.

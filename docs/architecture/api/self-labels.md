# Self-labels

A self-label records the solver's judgement about their own attempt.
`POST /api/attempts/{attempt_id}/labels` appends one `FailureMode`.
Readers use the latest label by creation time, with append order breaking
ties. Regular web practice shows the verdict without asking for a label.

## What each mode selects

| Attempt | Accepted mode | Solver's judgement |
|---|---|---|
| Solved | `none` | I solved it as expected. |
| Solved | `speed` | I took longer than I expected. |
| Failed | `gap` | I hadn't learned or retained the form. |
| Failed | `rust` | I knew the form but couldn't recall or apply it. |
| Failed | `syntax` | I knew what to write and made a coding slip. |
| Crashed on every case | No label accepted | The traceback records the failure. |

A timeout is a failed case. Its verification already records `timeout`.
The label describes the cause. Only the solver can judge whether a wrong
binary search bound came from a forgotten rule (`rust`) or a typing slip
(`syntax`). Prior practice outside the log can also distinguish `rust`
from a `gap`.

Skipping writes nothing. An explicit `none` counts as a label. An unlabelled
attempt gives no evidence that the solver saw the question.

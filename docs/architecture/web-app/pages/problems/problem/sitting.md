# The sitting

A wireframe of the page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

Opening `/algorithms/problems/:problem_id` serves the statement.
Start or the first submission begins the sitting. The example shows
the page opened from Problems before the clock starts.

```
+- /algorithms/problems/p-91c2 ----------------------------------------------------+
| Climbance    AI Engineering  [ Algorithms ]  Knowledge                   ☀  ≡    |
+----------------------------------------------------------------------------------+
| < Back to the problems    Minimum Cart Trips          0:00  [ Start ]  ( End )   |
+-----------------------------------------+----------------------------------------+
| Problem                                 | Python editor                          |
| medium · greedy · two-pointers          | 1  def solve(weights, capacity):       |
| Never attempted                         | 2  |                                   |
| Cards: Two pointers · Greedy            |                                        |
|                                         |                                        |
| Statement                               |                                        |
|   Find the minimum number of cart       |                                        |
|   trips for the given crate weights.    |                                        |
|                                         |                                        |
| Example                                 |                                        |
|   Cart capacity and example trips       |                                        |
|                                         |                                        |
| Constraints                             | [ Submit ]  Cmd/Ctrl+Enter             |
|   Input bounds                          | Judged against the problem tests       |
|                                         |                                        |
| Report this problem                     | Verdict appears after submission       |
| ( Start assisted sitting )              |                                        |
+-----------------------------------------+----------------------------------------+
```

## The bar

- The workspace header carries the back link and title on the left. The
  clock, its press and End stay in view on the right.
- The clock reads `0:00` beside `[ Start ]` until the user starts it.
  Once running, the press reads `[ Pause ]`, and once paused, `[ Resume ]`.
- A sitting a submission minted with no clock reads `untimed` in the clock's
  place, since `0:00` reads as a time the sitting took.
- The bar carries the problem's title, the page's only one, at the heading
  size. The statement column repeats none, since the bar keeps the title in view
  while the statement scrolls.

## The statement

- One line above the statement carries what the picked problem's page used to:
  the difficulty, the techniques, the attempts on this problem and the cards.
- The statement reads on the left and the editor takes the right, which is the
  one page in two columns.
- A quiet `Report this problem` press sits under the statement. It opens the
  dialog asking the author to retire the problem, and
  `README.md` gives the request. Start assisted sitting sits beside it
  while an assisted sitting is available.

## The editor and the verdict

- The editor opens on the signature every case calls, and the statement column
  does not repeat it. A second copy beside the editor's first line says the
  same thing twice.
- The verdict sits under the editor, so a failing case is read beside the code
  that failed it.
- The case strip carries one mark per case, in the order the problem carries its
  cases: `+` passed, `x` wrong, `~` timed out, `!` crashed.
- The failing case is drawn whole: the arguments, the expected value, and the
  value the submission returned.
- The submit press sits under the editor, beside the shortcut that fires it and
  the line saying what judges the submission.
- A quiet `Restore my last solve` press sits beside the submit press where the
  user has solved the problem before and the editor did not carry that code.

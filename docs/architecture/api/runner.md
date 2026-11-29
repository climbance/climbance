# Runner

How a solution is run. The runner is a component and can be replaced. A
`Verification` is append-only and cannot. So the meaning of a stored result is
fixed here rather than by whatever executed it.

## The cap and the verdict

- **The cap is wall clock around the `solve` call, measured in the child.**
  Interpreter start is excluded, since it moves with the machine's load. Two
  runs storing one number would otherwise not be comparable.
- **A case is decided by JSON equality on the returned value**, encoded with
  sorted keys. A tuple and a list are one answer under that rule, and `True`
  and `1` are two.
- **A case may carry a tolerance**, as `absolute_tolerance` and
  `relative_tolerance`, both zero by default. Two correct solutions computing
  a real number in different orders disagree in the last bits, and JSON
  equality compares a float bit for bit. With either bound above zero, two
  numbers pass when `math.isclose` holds under the two bounds. Lists and
  objects are compared element by element, and every other value by JSON
  equality.
- **A tolerance keeps `True` and `1` two answers**, as JSON equality does. It
  makes `8` and `8.0` one answer, which JSON equality does not. NaN fails
  every case, since `math.isclose` holds for no NaN.
- **The comparison runs in the runner's parent, never in the entry process.**
  The entry process is sent arguments and no expected return, so the sandbox
  never holds a case's answer.
- **Generation writes no tolerance yet.** The generator, the reference and the
  mutation loop compare by JSON equality alone. A generated statement
  therefore asks for a value that compares exactly: integers, strings,
  booleans and lists of those. A float there would have the draft rejected as
  `disagreed` however sound the statement is. A ratio is asked for as a
  reduced numerator and denominator. An authored template's case is the one
  writer of a tolerance today.
- **A problem admitting several correct returns does not land.** The
  alternative is a checker per problem, and every stored verdict would then
  depend on code the record does not name. The statement says how ties are
  broken, and a canonical and a reference disagreeing catches a statement
  that does not. The rule excludes a problem asking for any valid answer of
  many, and that cost is accepted until a core template needs one.
- **A return that JSON cannot encode is `CRASHED`.** The fault is the
  solution's rather than the case's. `WRONG` would file it beside an answer
  that was computed and is merely incorrect. The child does the encoding, so
  every runner uses the encoder `as_json` uses, or the same return would be
  decided differently by where it ran.
- **A solution defining no module-level `solve` fails every case as
  `CRASHED`.** Code that does not parse is rejected the same way. It is a
  verdict rather than an error, because a sitting reads this path for an
  attempt, and a submission with a syntax error is the ordinary case.
- **The stored cap is the child's**, since that is the number the case was
  judged by. The parent runs a slack timer of its own, which the runner owns.
- **A child reporting nothing is read from how it died.** The parent's timer
  firing is `TIMEOUT`. A signal is `CRASHED`, and a segfault and a kill under
  memory pressure both land there. An exit with no result is `CRASHED` too,
  since a solution calling `os._exit` ends its child that way. Raising it as
  the runner's fault would let a solution end the whole run.

## What a case result keeps

- **A crashed case carries what raised it**, as a traceback prints it over the
  solution's own lines. The runner's frames are left out, since they name no
  line the solver wrote. The solver reads which line raised, and a diagnosis
  reads a compile error the outcome alone would lose.
- **The error is stored on the case result**, not only shown.
  `../cli/diagnoser.md` has a diagnosis read a compile error months after the
  attempt, when only the record is left.
- **A case result names the rule that decided it**, as `rule`: `equal`,
  `close`, `unordered` or `unordered_close`. A stored verdict is re-read
  against the rule it was decided by, not the rule the runner applies later.
  `close` is the tolerance, and `unordered` is a set answer's sort, which only
  a recall applies. A case that returned no value was compared by no rule, and
  names none. A result written before the field existed names none either.
- **A wrong case stores the JSON it returned**, up to 64 KiB. A reopened
  sitting reads the failing case back from the record, and no rerun is spent
  on it. A larger return is not kept, since a 1 MiB case answered wrong on
  every submission would grow the log by that much each time. A case result
  written before the field existed keeps no return either, and the page says
  so.
- **A case result carries what the child measured.** The separating input a
  speedup search looks for is found from those numbers, and a result holding
  only the outcome would make every later search re-run the whole set.

## The runner's boundary

- **Verification runs locally**, so every submission is judged by whatever ran
  it.
- **No case observes another.** A solution memoising in a module global would
  otherwise answer one case from a cache built for a different one, and a wrong
  key would pass. Which mechanism gives that isolation is the runner's to
  choose.
- **A runner fault is raised, never recorded.** A subprocess that fails to
  start says nothing about the solution, and a stored `CRASHED` would reject a
  sound draft over the runner's own defect.
- **Comparison stays outside the runner.** A runner is handed code, the
  arguments and a cap, and returns what each call produced. The runner is
  never told what a case expects, so the rule deciding a case cannot vary by
  where the code ran.
- **A case yielding no value is read by the solution's role.** A canonical that
  crashed or timed out rejects the draft, since nothing establishes what the
  case returns. A reference that crashed or timed out is the ordinary path
  beyond its reach, and the case takes the canonical's answer, with
  `expected_from` naming the canonical.
- **An AI task's run goes through the broker's `/ai-run` relay**, and the
  runner answers each model call on the way with the harness's gateway.
  `../concepts/ai-task-grading.md` gives the grading.

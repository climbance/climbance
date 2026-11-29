"""Rule 37: a trade-off claim's `design_witness` decides its key from its
`premises`, on component kinds that passed the core's analytic checks."""

import ast
import concurrent.futures as cf
import hashlib
import math
from pathlib import Path
from typing import Any, cast

from climb.knowledge.authoring import design
from climb.knowledge.authoring.course import Course, Report
from climb.knowledge.authoring.design.selfcheck import Check, analytic, refused
from climb.knowledge.authoring.execution import Ran, Runs

CORE = Path(design.__file__).parent
# a design witness runs 20 seeds of each design at 21 sets of premises
TIMEOUT = 180


def digest() -> str:
    """The core's source: a changed core runs every check and witness again."""
    files = sorted(CORE.glob("*.py"))
    return hashlib.sha256(b"".join(f.read_bytes() for f in files)).hexdigest()[:16]


def _checks(runs: Runs, core: str) -> list[Check]:
    kept: list[list[Any]] = runs.kept(
        f"design-selfcheck {core}",
        "design self-checks",
        lambda: [[c.name, list(c.kinds), c.measured, c.expected, c.tolerance] for c in analytic()],
    )
    return [Check(n, tuple(kinds), m, e, t) for n, kinds, m, e, t in kept]


def kinds_used(code: str) -> set[str]:
    """The names a witness imports from the core."""
    found: set[str] = set()
    for node in ast.walk(ast.parse(code)):
        if isinstance(node, ast.ImportFrom) and (node.module or "").startswith(design.__name__):
            found |= {alias.name for alias in node.names}
    return found


def premised(concept: dict[str, Any]) -> str | None:
    """The premises bound as the witness's first line, or None when they are
    not an inline table of finite numbers."""
    premises: object = concept.get("premises")
    if not isinstance(premises, dict) or not premises:
        return None
    numbers = cast(dict[str, object], premises)
    if any(type(v) not in (int, float) or not math.isfinite(v) for v in numbers.values()):  # pyright: ignore[reportArgumentType]
        return None
    return f"premises = {numbers!r}\n"


def designs(course: Course, report: Report, pool: cf.Executor, runs: Runs) -> int:
    traded = {n: c for n, c in course.concepts.items() if "design_witness" in c}
    if not traded:
        return 0
    core = digest()
    checks = _checks(runs, core)
    for check in checks:
        if not check.passed:
            report.error(37, "the witness core", str(check))
    banned = refused(checks)
    jobs: dict[cf.Future[Ran], str] = {}
    for name, concept in traded.items():
        at = f"{concept['_file']} {name}"
        code = concept["design_witness"].lstrip("\n")
        if used := sorted(kinds_used(code) & banned):
            report.error(37, at, f"uses {', '.join(used)}, which failed the core's checks")
            continue
        bound = premised(concept)
        if bound is None:
            continue  # rule 27 names the premises
        header = f"# witness core {core}\n{bound}"
        jobs[pool.submit(runs.run, header + code, timeout=TIMEOUT)] = name
    for future in cf.as_completed(jobs):
        _compared(course.concepts[jobs[future]], jobs[future], future.result(), report)
    return len(jobs)


def _compared(concept: dict[str, Any], name: str, ran: Ran, report: Report) -> None:
    at = f"{concept['_file']} {name}"
    status, out, err = ran
    got = (out + (err if status else "")).strip("\n")
    last = got.rsplit("\n", 1)[-1]
    if not last.startswith("holds: "):
        report.error(37, at, f"the design witness ends {last[-100:]!r}, not holds: <design>")
        return
    if got != concept.get("output", "").strip("\n"):
        report.error(37, at, "the design witness prints other than the output shown")
        return
    key = last.removeprefix("holds: ")
    if key.lower() not in concept.get("claim", "").lower():
        report.error(37, at, f"the claim does not name {key}, the design the witness holds")

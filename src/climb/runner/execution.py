"""The one call the executor sits behind: JSON in, JSON out, no callable."""

import ast
import contextlib
import json
import multiprocessing
import os
import platform
import select
import signal
import sys
import traceback
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

from starlette.concurrency import run_in_threadpool

from climb.runner import child, remote

# slack on the parent's own timer, beyond the cap the child enforces. It covers
# the child's start and catches a child stuck where no Python-level timer
# fires.
STARTUP_MS = 2000

# the backend and the interpreter, as a verification stores them. Opaque to
# every reader, so the format is this module's alone
LOCAL_RUNNER = f"subprocess/{sys.implementation.name}-{platform.python_version()}"

# a child per case, forked from a server that imported the child's module once:
# an interpreter start per case cost some 40ms before the solution ran. The
# server imports `__main__` too, or every child would run the console script's
# imports again. A plain module run with `python -m` is not preloaded, and pays
# that per case
_FORKS = multiprocessing.get_context("forkserver")
_FORKS.set_forkserver_preload(["__main__", "climb.runner.child"])


class RunnerError(RuntimeError):
    """The runner's own fault, raised rather than recorded as a verdict."""


class RunOutcome(StrEnum):
    # three rather than four: nothing below this boundary knows what was
    # expected
    RETURNED = "returned"
    TIMEOUT = "timeout"
    CRASHED = "crashed"


@dataclass(frozen=True)
class CaseRun:
    outcome: RunOutcome
    value: Any = None
    # absent where the child measured nothing: code that never reached `solve`,
    # or a timeout the parent's own timer decided
    elapsed_ms: int | None = None
    error: str | None = None  # what raised, on a crash alone

    @property
    def returned(self) -> bool:
        return self.outcome is RunOutcome.RETURNED


def runner() -> str:
    """The backend a run is answered by, as a verification stores it."""
    return remote.RUNNER if os.environ.get(remote.BROKER) else LOCAL_RUNNER


def run(
    code: str,
    args: Sequence[Sequence[Any]],
    *,
    cap_ms: int,
    repeats: Sequence[int] | None = None,
    stop_early: bool = False,
) -> list[CaseRun]:
    """One run per argument tuple. `repeats` says how many times `solve` is
    called on each, one entry per tuple, and the cap covers the sum. Absent is
    one call each, which is every case but a separating one."""
    cases, counts, refused = _checked(code, args, cap_ms, repeats)
    if refused is not None:
        return refused

    if base := os.environ.get(remote.BROKER):
        return _brokered(base, code, cases, cap_ms, counts, stop_early)

    results: list[CaseRun] = []
    with TemporaryDirectory() as work:
        for index, (one, count) in enumerate(zip(cases, counts, strict=True)):
            result = _answered(Path(work) / f"{index}.json", code, one, cap_ms, count)
            results.append(result)
            # never at a returned value, however wrong: the backend is not told
            # what a case expects
            if stop_early and not result.returned:
                break
    return results


async def run_async(
    code: str,
    args: Sequence[Sequence[Any]],
    *,
    cap_ms: int,
    repeats: Sequence[int] | None = None,
    stop_early: bool = False,
) -> list[CaseRun]:
    """`run`, awaiting the broker so the wait holds no thread: `api/README.md`,
    Routes that wait. The local subprocess, with no broker named, takes one."""
    base = os.environ.get(remote.BROKER)
    if not base:
        return await run_in_threadpool(
            run, code, args, cap_ms=cap_ms, repeats=repeats, stop_early=stop_early
        )
    cases, counts, refused = _checked(code, args, cap_ms, repeats)
    if refused is not None:
        return refused
    body = remote.request(code, cases, cap_ms, counts, stop_early)
    try:
        answered = await remote.brokered_async(base, body)
    except remote.RemoteFault as fault:
        raise RunnerError(str(fault)) from fault
    return _read_cases(answered, len(cases), stop_early)


def _checked(
    code: str, args: Sequence[Sequence[Any]], cap_ms: int, repeats: Sequence[int] | None
) -> tuple[list[list[Any]], list[int], list[CaseRun] | None]:
    """The cases and their repeat counts, and every case crashed where the code
    cannot reach `solve`."""
    # the whole set in one call: a per-case boundary is a round trip per case
    # once the executor is remote
    if cap_ms <= 0:
        raise ValueError("a cap of nothing decides nothing about the solution")
    cases = [list(one) for one in args]
    counts = list(repeats) if repeats is not None else [1] * len(cases)
    if len(counts) != len(cases):
        raise ValueError("a repeat count per argument tuple, or none at all")
    why = unrunnable(code)
    # every case, whatever `stop_early` says: nothing ran, so there is nothing
    # to stop at
    refused = [CaseRun(RunOutcome.CRASHED, error=why) for _ in cases] if why else None
    return cases, counts, refused


def defines_solve(code: str) -> bool:
    return unrunnable(code) is None


def unrunnable(code: str) -> str | None:
    """Why the code cannot reach `solve`, or `None` where it can."""
    # read from the tree: a module whose import does not terminate must not
    # reach the cap
    try:
        tree = ast.parse(code, "<solution>")
    except SyntaxError as error:
        return "".join(traceback.format_exception_only(error))
    if not any(_defines(node) for node in tree.body):
        return "no module-level `solve` is defined"
    return None


def _defines(node: ast.stmt) -> bool:
    match node:
        case ast.FunctionDef(name="solve") | ast.AsyncFunctionDef(name="solve"):
            return True
        case ast.Assign(targets=targets):
            return any(isinstance(one, ast.Name) and one.id == "solve" for one in targets)
        case ast.AnnAssign(target=ast.Name(id="solve"), value=value):
            return value is not None
        case _:
            return False


def _brokered(
    base: str,
    code: str,
    cases: list[list[Any]],
    cap_ms: int,
    counts: list[int],
    stop_early: bool,
) -> list[CaseRun]:
    try:
        answered = remote.brokered(base, remote.request(code, cases, cap_ms, counts, stop_early))
    except remote.RemoteFault as fault:
        raise RunnerError(str(fault)) from fault
    return _read_cases(answered, len(cases), stop_early)


def _read_cases(answered: list[dict[str, Any]], wanted: int, stop_early: bool) -> list[CaseRun]:
    try:
        results = [_reads(one) for one in answered]
    except (KeyError, TypeError, ValueError) as error:
        raise RunnerError("the broker returned an invalid case result") from error
    stopped = stop_early and results and not results[-1].returned
    if len(results) > wanted or (len(results) < wanted and not stopped):
        raise RunnerError(f"the broker reported {len(results)} of {wanted} cases")
    return results


def _reads(case: dict[str, Any]) -> CaseRun:
    outcome = RunOutcome(case["outcome"])
    encoded = case["value"]
    elapsed = case["elapsed_ms"]
    if (outcome is RunOutcome.RETURNED) != (encoded is not None):
        raise ValueError("the reported value disagrees with the outcome")
    if encoded is not None and not isinstance(encoded, str):
        raise ValueError("the reported value must be encoded JSON")
    if elapsed is not None and (type(elapsed) is not int or elapsed < 0):
        raise ValueError("invalid elapsed time")
    if case.get("error") is not None and not isinstance(case["error"], str):
        raise ValueError("invalid case error")
    return CaseRun(
        outcome,
        json.loads(encoded) if encoded is not None else None,
        elapsed,
        case.get("error"),
    )


def _answered(
    result_path: Path,
    code: str,
    args: list[Any],
    cap_ms: int,
    repeats: int = 1,
) -> CaseRun:
    # one case per child: `api/runner.md` requires that no case observes another
    process = _FORKS.Process(
        target=child.case, args=(code, args, cap_ms, repeats, str(result_path))
    )
    try:
        process.start()
    except OSError as error:
        raise RunnerError(f"the local runner could not start: {error}") from error
    assert process.pid is not None
    try:
        # the sentinel is readable once the child exits, so nothing polls
        ready, _, _ = select.select([process.sentinel], [], [], (cap_ms + STARTUP_MS) / 1000)
        if not ready:
            return CaseRun(RunOutcome.TIMEOUT)
    finally:
        # on every path: what the solution spawned outlives a child that
        # reported its own timeout. Reaped after, so an exit code is kept
        _kill(process.pid)
        process.join()
    exitcode = process.exitcode
    process.close()
    assert exitcode is not None
    return _reported(result_path, exitcode)


def _kill(pid: int) -> None:
    """The group, not the process: the child made itself its session's
    leader."""
    with contextlib.suppress(ProcessLookupError, PermissionError):
        os.killpg(pid, signal.SIGKILL)


def _reported(path: Path, returncode: int) -> CaseRun:
    """What the child wrote, or how it died where it wrote nothing."""
    try:
        reported = json.loads(path.read_text())
    except FileNotFoundError, json.JSONDecodeError:
        # a signal is where a segfault and an OOM kill land, and `os._exit` in
        # the solution is the rest: as the entry process answers it
        if returncode < 0:
            return CaseRun(RunOutcome.CRASHED, error=f"killed by signal {-returncode}")
        return CaseRun(RunOutcome.CRASHED, error=f"exited {returncode} without a result")
    return _reads(reported)

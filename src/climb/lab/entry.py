"""The entry process of a lab session: loads workers, then runs one operation
per line of standard input. `docs/architecture/api/lab.md` gives the lines.

Imports nothing from the package, since the broker sends this file alone.
"""

import ast
import inspect
import json
import linecache
import os
import signal
import sys
import time
import traceback
from collections.abc import Callable
from types import FrameType, ModuleType
from typing import IO, Any

# one operation's output, encoded, and the part of an error that is kept
OUTPUT_BYTES = 1 << 20
ERROR_CHARS = 4000


class Expired(BaseException):
    """Outside `Exception`, so a worker catching that cannot swallow it."""


def _expire(_signum: int, _frame: FrameType | None) -> None:
    raise Expired


class Timer:
    """One call under the limit, and how long it took."""

    def __init__(self, limit_ms: int) -> None:
        self.limit_ms = limit_ms
        self.elapsed_ms = 0.0
        signal.signal(signal.SIGALRM, _expire)

    def run[T](self, call: Callable[[], T]) -> T:
        signal.setitimer(signal.ITIMER_REAL, self.limit_ms / 1000)
        started = time.perf_counter_ns()
        try:
            return call()
        finally:
            self.elapsed_ms = (time.perf_counter_ns() - started) / 1e6
            signal.setitimer(signal.ITIMER_REAL, 0)


def public_function(tree: ast.Module) -> str:
    """The name of the worker's one public function."""
    names = {
        node.name
        for node in tree.body
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.name[0] != "_"
    }
    if not names:
        raise ValueError("A worker needs one public function, and this code has none.")
    if len(names) > 1:
        raise ValueError(
            f"A worker needs one public function, and this code has {len(names)}: "
            f"{', '.join(sorted(names))}. Start a helper's name with an underscore."
        )
    return names.pop()


def load(name: str, code: str) -> Callable[..., Any]:
    source = f"<{name}>"
    # a compiled string has no file a traceback could read its lines from
    linecache.cache[source] = (len(code), None, code.splitlines(keepends=True), source)
    tree = ast.parse(code, source)
    function = public_function(tree)
    # registered under its own name: `dataclasses` looks its class's module up
    module = sys.modules[source] = ModuleType(source)
    exec(compile(tree, source, "exec"), module.__dict__)
    return module.__dict__[function]


def inputs_of(function: Callable[..., Any]) -> dict[str, list[str]]:
    """Every input, and those with a default, which can be left out."""
    variadic = (inspect.Parameter.VAR_POSITIONAL, inspect.Parameter.VAR_KEYWORD)
    parameters = inspect.signature(function).parameters.values()
    named = [each for each in parameters if each.kind not in variadic]
    return {
        "inputs": [each.name for each in named],
        "optional": [each.name for each in named if each.default is not each.empty],
    }


def described(error: BaseException, name: str, limit_ms: int) -> str:
    """The error as a traceback prints it, over the worker's own frames."""
    if isinstance(error, Expired):
        return f"{name} ran past its limit of {limit_ms} ms."
    try:
        report = traceback.TracebackException.from_exception(error)
        report.stack = traceback.StackSummary.from_list(
            [frame for frame in report.stack if frame.filename == f"<{name}>"]
        )
        return "".join(report.format())[-ERROR_CHARS:]
    except Exception:
        return f"{type(error).__name__} in {name}"


def encoded(output: object) -> str:
    try:
        line = json.dumps(output, allow_nan=False)
    except (TypeError, ValueError, RecursionError) as error:
        raise ValueError(f"The output cannot be sent as JSON: {error}") from None
    if len(line) > OUTPUT_BYTES:
        raise ValueError(f"The output is over the limit of {OUTPUT_BYTES} bytes.")
    return line


def operate(worker: Callable[..., Any], name: str, inputs: dict[str, Any], timer: Timer) -> str:
    try:
        output = encoded(timer.run(lambda: worker(**inputs)))
    except BaseException as error:
        failed = {"error": described(error, name, timer.limit_ms), "elapsed_ms": timer.elapsed_ms}
        return json.dumps(failed)
    return f'{{"output": {output}, "elapsed_ms": {timer.elapsed_ms}}}'


def streams() -> tuple[IO[str], IO[str]]:
    """The session's own streams, taken from the workers: a worker's print
    would otherwise land among the results."""
    into, out = os.fdopen(os.dup(0)), os.fdopen(os.dup(1), "w")
    os.dup2(2, 1)
    silent = os.open(os.devnull, os.O_RDONLY)
    os.dup2(silent, 0)
    os.close(silent)
    return into, out


def serve(into: IO[str], out: IO[str]) -> None:
    def send(line: str) -> None:
        out.write(line + "\n")
        out.flush()

    header = json.loads(into.readline())
    timer = Timer(header["limit_ms"])
    # thrown away: the first call after a container boots otherwise runs on
    # pages gVisor has not touched yet
    operate(lambda: 0, "", {}, timer)
    send('{"ready": true}')

    workers: dict[str, Callable[..., Any]] = {}
    for name, code in header["workers"].items():
        try:
            workers[name] = timer.run(lambda name=name, code=code: load(name, code))
            send(json.dumps(inputs_of(workers[name])))
        except BaseException as error:
            send(json.dumps({"error": described(error, name, timer.limit_ms)}))

    for line in into:
        asked = json.loads(line)
        send(operate(workers[asked["worker"]], asked["worker"], asked["inputs"], timer))


if __name__ == "__main__":
    serve(*streams())

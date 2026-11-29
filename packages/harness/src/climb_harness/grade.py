import json
import math
import os
import subprocess
import sys
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import IO, cast

from climb_harness.gateway import Gateway, Models
from climb_harness.metrics import metric
from climb_harness.task import AITask, CaseSet

DRIVER = Path(__file__).with_name("driver.py")

# the wall-clock cap on one grading, far above any component's time: time
# enters no score, so the cap only ends a run that hangs
CAP_SECONDS = 600

# a hash-ordered set iterates in the same order on every run
HASH_SEED = "0"

# the gateway's reply to one call the component made
type Answer = Callable[[object], dict[str, object]]

# the header in, each case's line out, and each call answered on the way. The
# engine passes one through the broker; `launch_locally` runs the driver in a
# subprocess
type Launch = Callable[[bytes, Answer], bytes]

# one case's answer, and the error it raised instead
type Reply = tuple[tuple[str, ...], str | None]


class LaunchFailed(Exception):
    pass


# the tail of the driver's standard error a failed launch reports
STDERR_TAIL = 2000


def exchange(line: bytes, answer: Answer) -> bytes | None:
    """The reply to `line` where it is a call, and None where it is a case's."""
    try:
        sent = json.loads(line)
    except ValueError:
        return None
    if not isinstance(sent, dict) or "call" not in sent:
        return None
    call = cast(dict[str, object], sent)["call"]
    return (json.dumps(answer(call)) + "\n").encode()


def launch_locally(stdin: bytes, answer: Answer) -> bytes:
    # -P keeps the driver's directory off the path; -I would drop PYTHONHASHSEED
    env = {"PYTHONHASHSEED": HASH_SEED, "PATH": os.environ.get("PATH", "")}
    process = subprocess.Popen(
        [sys.executable, "-P", "-s", str(DRIVER)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
    )
    assert process.stdin is not None and process.stdout is not None and process.stderr is not None
    expired = threading.Event()

    def stop() -> None:
        expired.set()
        process.kill()

    timer = threading.Timer(CAP_SECONDS, stop)
    timer.start()
    tail = bytearray()
    drain = threading.Thread(target=_keep_tail, args=(process.stderr, tail), daemon=True)
    drain.start()
    out = bytearray()
    try:
        _write(process.stdin, stdin)
        for line in process.stdout:
            reply = exchange(line, answer)
            if reply is None:
                out += line
            else:
                _write(process.stdin, reply)
    finally:
        process.stdin.close()
        returncode = process.wait()
        timer.cancel()
        drain.join()
        process.stdout.close()
        process.stderr.close()
    if expired.is_set():
        raise LaunchFailed(f"timed out after {CAP_SECONDS}s")
    if returncode != 0:
        raise LaunchFailed(tail.decode(errors="replace"))
    return bytes(out)


def _write(pipe: IO[bytes], data: bytes) -> None:
    # a driver that exited closed its end, and its exit code says why
    try:
        pipe.write(data)
        pipe.flush()
    except BrokenPipeError:
        pass


def _keep_tail(stream: IO[bytes], tail: bytearray) -> None:
    while chunk := stream.read(1 << 16):
        tail += chunk
        del tail[:-STDERR_TAIL]


@dataclass(frozen=True)
class CaseResult:
    id: str
    slice: str
    answer: tuple[str, ...]
    expected: tuple[str, ...]
    score: float
    error: str | None


@dataclass(frozen=True)
class Grading:
    set: CaseSet
    score: float
    slice_scores: dict[str, float]
    under_floor: tuple[str, ...]
    passed: bool
    # each case's result on the visible set, and none on the hidden set
    cases: tuple[CaseResult, ...] | None
    error: str | None = None


def mean(values: list[float]) -> float:
    # fsum: exactly rounded, so no summation order moves the last digit
    return math.fsum(values) / len(values)


def request(task: AITask, code: str, inputs: list[str], seed: int) -> bytes:
    # inputs alone: a component that read an expected answer could return it
    header = {
        "interface": task.interface,
        "code": code,
        "seed": seed,
        "params": task.interface_params,
        "documents": list(task.documents),
        "inputs": inputs,
    }
    return (json.dumps(header) + "\n").encode()


def answers(stdout: bytes, count: int) -> list[Reply]:
    lines = [json.loads(line) for line in stdout.decode().splitlines() if line]
    if lines and "fatal" in lines[0]:
        raise LaunchFailed(lines[0]["fatal"])
    if len(lines) != count:
        raise LaunchFailed(f"{len(lines)} answers to {count} cases")
    return [(tuple(line.get("answer", ())), line.get("error")) for line in lines]


def run(
    task: AITask, code: str, inputs: list[str], seed: int, launch: Launch, models: Models | None
) -> tuple[list[Reply], str | None]:
    gateway = Gateway(models)
    try:
        stdout = launch(request(task, code, inputs, seed), gateway.answer)
        return answers(stdout, len(inputs)), None
    except LaunchFailed as failed:
        # every case scores as a wrong answer
        return [((), None)] * len(inputs), str(failed)


def grade(
    task: AITask,
    code: str,
    which: CaseSet = "hidden",
    *,
    seed: int = 0,
    launch: Launch = launch_locally,
    models: Models | None = None,
) -> Grading:
    cases = task.cases_in(which)
    inputs = [case.input for case in cases]
    replies, error = run(task, code, inputs, seed, launch, models)
    score = metric(task.metric, **task.metric_params)
    results = [
        CaseResult(
            id=case.id,
            slice=case.slice,
            answer=answer,
            expected=case.expected,
            score=0.0 if case_error else score(answer, case.expected),
            error=case_error,
        )
        for case, (answer, case_error) in zip(cases, replies, strict=True)
    ]
    slice_scores = {
        name: mean([r.score for r in results if r.slice == name])
        for name in sorted({r.slice for r in results})
    }
    total = mean([r.score for r in results])
    under = tuple(name for name, value in slice_scores.items() if value < task.floors[name])
    return Grading(
        set=which,
        score=total,
        slice_scores=slice_scores,
        under_floor=under,
        passed=error is None and total >= task.bar and not under,
        cases=tuple(results) if which == "visible" else None,
        error=error,
    )

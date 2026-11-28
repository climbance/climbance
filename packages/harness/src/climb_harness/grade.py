import json
import math
import os
import subprocess
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from climb_harness.metrics import metric
from climb_harness.task import AITask, CaseSet

DRIVER = Path(__file__).with_name("driver.py")

# the wall-clock cap on one grading, far above any component's time: time
# enters no score, so the cap only ends a run that hangs
CAP_SECONDS = 600

# a hash-ordered set iterates in the same order on every run
HASH_SEED = "0"

# standard input in, standard output out. The engine passes one through the
# broker; `launch_locally` runs the driver in a subprocess
type Launch = Callable[[bytes], bytes]

# one case's answer, and the error it raised instead
type Reply = tuple[tuple[str, ...], str | None]


class LaunchFailed(Exception):
    pass


def launch_locally(stdin: bytes) -> bytes:
    # -P keeps the driver's directory off the path; -I would drop PYTHONHASHSEED
    env = {"PYTHONHASHSEED": HASH_SEED, "PATH": os.environ.get("PATH", "")}
    try:
        done = subprocess.run(
            [sys.executable, "-P", "-s", str(DRIVER)],
            input=stdin,
            capture_output=True,
            env=env,
            timeout=CAP_SECONDS,
        )
    except subprocess.TimeoutExpired as expired:
        raise LaunchFailed(f"timed out after {CAP_SECONDS}s") from expired
    if done.returncode != 0:
        raise LaunchFailed(done.stderr.decode(errors="replace")[-2000:])
    return done.stdout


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
    }
    lines = [header, *({"input": text} for text in inputs)]
    return "".join(json.dumps(line) + "\n" for line in lines).encode()


def answers(stdout: bytes, count: int) -> list[Reply]:
    lines = [json.loads(line) for line in stdout.decode().splitlines() if line]
    if lines and "fatal" in lines[0]:
        raise LaunchFailed(lines[0]["fatal"])
    if len(lines) != count:
        raise LaunchFailed(f"{len(lines)} answers to {count} cases")
    return [(tuple(line.get("answer", ())), line.get("error")) for line in lines]


def run(
    task: AITask, code: str, inputs: list[str], seed: int, launch: Launch
) -> tuple[list[Reply], str | None]:
    try:
        return answers(launch(request(task, code, inputs, seed)), len(inputs)), None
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
) -> Grading:
    cases = task.cases_in(which)
    replies, error = run(task, code, [case.input for case in cases], seed, launch)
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

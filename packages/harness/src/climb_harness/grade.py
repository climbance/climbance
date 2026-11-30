import json
import math
import os
import subprocess
import sys
import threading
from collections.abc import Callable
from dataclasses import dataclass, replace
from pathlib import Path
from typing import IO, cast

from climb_harness.extraction import Outcome, outcomes, precision_recall, read_answer
from climb_harness.gateway import Gateway, Generator, Models
from climb_harness.metrics import Metric, metric
from climb_harness.stages import declared, paired_interval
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

# one case's answer as the driver sent it, the error it raised instead, the
# model inputs it sent and the tokens they spent
type Reply = tuple[object, str | None, int, int]

# the kinds whose gateway answers `generate` alone, so the token budget counts
# one unit
GENERATE_ONLY = frozenset({"extraction"})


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
    # the model inputs the case sent: texts embedded, documents reranked and
    # generation's tokens
    cost: int = 0
    # each schema field's outcome, on an extraction case
    outcomes: tuple[Outcome, ...] = ()
    tokens: int = 0
    # over the task's token budget, so scored as a wrong answer
    over_budget: bool = False

    @property
    def precision(self) -> float | None:
        return precision_recall(self.outcomes)[0]

    @property
    def recall(self) -> float | None:
        return precision_recall(self.outcomes)[1]


@dataclass(frozen=True)
class Ablation:
    """One declared stage removed: the grading again, and the 95% paired
    interval on each case's change from the full grading."""

    stage: str
    score: float
    # the mean model inputs per case, the stage removed
    cost: float
    score_change: tuple[float, float]
    cost_change: tuple[float, float]
    error: str | None = None

    @property
    def earned(self) -> bool:
        # removing it dropped the score or raised the cost beyond the noise
        return self.score_change[1] < 0 or self.cost_change[0] > 0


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
    # the mean model inputs per case
    cost: float = 0.0
    ablations: tuple[Ablation, ...] = ()
    # an extraction grading's, over every field of the set: reported, deciding
    # nothing
    precision: float | None = None
    recall: float | None = None
    # the share of cases answered inside the schema
    schema_valid: float | None = None
    # each field's precision and recall, on the visible set alone
    field_scores: dict[str, tuple[float | None, float | None]] | None = None
    # the mean and the most tokens per case, and the indexing pass's
    tokens: float = 0.0
    most_tokens: int = 0
    index_tokens: int = 0
    # how many cases went over the token budget
    over_budget: int = 0
    index_over_budget: bool = False

    @property
    def unearned(self) -> tuple[str, ...]:
        """The declared stages that did not earn their place."""
        return tuple(a.stage for a in self.ablations if not a.earned)


def mean(values: list[float]) -> float:
    # fsum: exactly rounded, so no summation order moves the last digit
    return math.fsum(values) / len(values)


def request(
    task: AITask, code: str, inputs: list[str], seed: int, ablate: str | None = None
) -> bytes:
    # inputs alone: a component that read an expected answer could return it
    header = {
        "interface": task.interface,
        "code": code,
        "seed": seed,
        "params": task.interface_params,
        "documents": list(task.documents),
        "schema": list(task.schema),
        "inputs": inputs,
        "ablate": ablate,
    }
    return (json.dumps(header) + "\n").encode()


def answers(stdout: bytes, count: int) -> tuple[list[Reply], int]:
    """Each case's reply, and the indexing pass's tokens."""
    lines = [json.loads(line) for line in stdout.decode().splitlines() if line]
    fatal = next((line["fatal"] for line in lines if "fatal" in line), None)
    if fatal is not None:
        raise LaunchFailed(fatal)
    indexed = sum(int(line["indexed"]) for line in lines if "indexed" in line)
    lines = [line for line in lines if "indexed" not in line]
    if len(lines) != count:
        raise LaunchFailed(f"{len(lines)} answers to {count} cases")
    return [
        (
            line.get("answer", ()),
            line.get("error"),
            int(line.get("cost", 0)),
            int(line.get("tokens", 0)),
        )
        for line in lines
    ], indexed


def run(
    task: AITask,
    code: str,
    inputs: list[str],
    seed: int,
    launch: Launch,
    models: Models | None,
    ablate: str | None = None,
    generator: Generator | None = None,
) -> tuple[list[Reply], int, str | None]:
    gateway = Gateway(None if task.interface in GENERATE_ONLY else models, generator)
    try:
        stdout = launch(request(task, code, inputs, seed, ablate), gateway.answer)
        replies, indexed = answers(stdout, len(inputs))
        return replies, indexed, None
    except LaunchFailed as failed:
        # every case scores as a wrong answer
        return [((), None, 0, 0)] * len(inputs), 0, str(failed)


def over(budget: int | None, tokens: int) -> bool:
    return budget is not None and tokens > budget


def case_metric(task: AITask) -> Metric:
    if task.interface == "extraction":
        return metric(task.metric, **task.metric_params, schema=task.schema)
    return metric(task.metric, **task.metric_params)


def read_reply(task: AITask, raw: object, raised: str | None) -> tuple[tuple[str, ...], str | None]:
    """The case's answer as the metric reads it, and its error: an
    extraction answer outside the schema is one."""
    if raised is not None:
        return (), raised
    if task.interface != "extraction":
        return tuple(str(item) for item in cast(list[object], raw or [])), None
    answer, outside = read_answer(task.schema, raw)
    return answer, outside and f"outside the schema: {outside}"


def results(
    task: AITask,
    code: str,
    which: CaseSet,
    seed: int,
    launch: Launch,
    models: Models | None,
    ablate: str | None = None,
    generator: Generator | None = None,
) -> tuple[list[CaseResult], int, str | None]:
    """Each case's result, and the indexing pass's tokens. A case over the
    token budget scores as a wrong answer, and every case does when the
    indexing pass went over its budget."""
    cases = task.cases_in(which)
    inputs = [c.input for c in cases]
    replies, indexed, error = run(task, code, inputs, seed, launch, models, ablate, generator)
    score = case_metric(task)
    extracting = task.interface == "extraction"
    unindexed = over(task.index_budget, indexed)
    graded: list[CaseResult] = []
    for case, (raw, raised, cost, tokens) in zip(cases, replies, strict=True):
        answer, case_error = read_reply(task, raw, raised)
        spent = over(task.token_budget, tokens)
        graded.append(
            CaseResult(
                id=case.id,
                slice=case.slice,
                answer=answer,
                expected=case.expected,
                score=0.0
                if case_error or spent or unindexed
                else score(answer, case.expected),
                error=case_error,
                cost=cost,
                outcomes=outcomes(task.schema, answer, case.expected) if extracting else (),
                tokens=tokens,
                over_budget=spent,
            )
        )
    return graded, indexed, error


def grade(
    task: AITask,
    code: str,
    which: CaseSet = "hidden",
    *,
    seed: int = 0,
    launch: Launch = launch_locally,
    models: Models | None = None,
    ablate: bool = False,
    stages: tuple[str, ...] | None = None,
    generator: Generator | None = None,
) -> Grading:
    """Grades `code` on `which`. With `ablate`, grades it again once per
    declared stage, that stage removed, or per stage of `stages` it declares."""
    full, indexed, error = results(task, code, which, seed, launch, models, generator=generator)
    slice_scores = {
        name: mean([r.score for r in full if r.slice == name])
        for name in sorted({r.slice for r in full})
    }
    total = mean([r.score for r in full])
    under = tuple(name for name, value in slice_scores.items() if value < task.floors[name])
    spent = sum(r.over_budget for r in full)
    unindexed = over(task.index_budget, indexed)
    graded = Grading(
        set=which,
        score=total,
        slice_scores=slice_scores,
        under_floor=under,
        passed=error is None
        and total >= task.bar
        and not under
        and not spent
        and not unindexed,
        cases=tuple(full) if which == "visible" else None,
        error=error,
        cost=mean([float(r.cost) for r in full]),
        tokens=mean([float(r.tokens) for r in full]),
        most_tokens=max(r.tokens for r in full),
        index_tokens=indexed,
        over_budget=spent,
        index_over_budget=unindexed,
        ablations=tuple(
            ablation(task, code, which, stage, full, seed, launch, models, generator)
            for stage in declared(task, code)
            if stages is None or stage in stages
        )
        if ablate and error is None
        else (),
    )
    return with_fields(task, graded, full) if task.interface == "extraction" else graded


def with_fields(task: AITask, graded: Grading, full: list[CaseResult]) -> Grading:
    every: list[Outcome] = [outcome for r in full for outcome in r.outcomes]
    precision, recall = precision_recall(every)
    by_field = {
        field["name"]: precision_recall([r.outcomes[position] for r in full])
        for position, field in enumerate(task.schema)
    }
    return replace(
        graded,
        precision=precision,
        recall=recall,
        schema_valid=mean([0.0 if r.error else 1.0 for r in full]),
        field_scores=by_field if graded.set == "visible" else None,
    )


def ablation(
    task: AITask,
    code: str,
    which: CaseSet,
    stage: str,
    full: list[CaseResult],
    seed: int,
    launch: Launch,
    models: Models | None,
    generator: Generator | None = None,
) -> Ablation:
    removed, _, error = results(task, code, which, seed, launch, models, stage, generator)
    return Ablation(
        stage=stage,
        score=mean([r.score for r in removed]),
        cost=mean([float(r.cost) for r in removed]),
        score_change=paired_interval([r.score for r in removed], [r.score for r in full]),
        cost_change=paired_interval(
            [float(r.cost) for r in removed], [float(r.cost) for r in full]
        ),
        error=error,
    )

import math
from collections.abc import Mapping
from dataclasses import dataclass

from climb_harness.gateway import Models
from climb_harness.grade import Launch, case_metric, launch_locally, mean, read_reply, run
from climb_harness.task import AITask


@dataclass(frozen=True)
class EvalCase:
    input: str
    expected: tuple[str, ...]


@dataclass(frozen=True)
class EvalSet:
    """A component passes when its mean metric reaches the threshold."""

    cases: tuple[EvalCase, ...]
    threshold: float

    def __post_init__(self) -> None:
        if not self.cases:
            raise ValueError("an eval set holds at least one case")
        if not 0 <= self.threshold <= 1 or math.isnan(self.threshold):
            raise ValueError(f"threshold {self.threshold} is outside [0, 1]")


@dataclass(frozen=True)
class EvalGrading:
    clean_score: float
    clean_passed: bool
    variant_scores: dict[str, float]
    caught: tuple[str, ...]
    # the share of variants failed; zero when the clean component failed too
    score: float
    clean_error: str | None = None


def score_on(
    task: AITask,
    eval_set: EvalSet,
    code: str,
    seed: int,
    launch: Launch,
    models: Models | None = None,
) -> tuple[float, str | None]:
    inputs = [case.input for case in eval_set.cases]
    # the eval set's own cases: the task's budget governs its grading alone
    replies, _, error = run(task, code, inputs, seed, launch, models)
    score = case_metric(task)
    read = [read_reply(task, raw, raised) for raw, raised, _, _ in replies]
    return mean(
        [
            0.0 if case_error else score(answer, case.expected)
            for case, (answer, case_error) in zip(eval_set.cases, read, strict=True)
        ]
    ), error


def grade_eval(
    task: AITask,
    eval_set: EvalSet,
    clean: str,
    variants: Mapping[str, str],
    *,
    seed: int = 0,
    launch: Launch = launch_locally,
    models: Models | None = None,
) -> EvalGrading:
    if not variants:
        raise ValueError("no variant to catch")
    clean_score, error = score_on(task, eval_set, clean, seed, launch, models)
    clean_passed = error is None and clean_score >= eval_set.threshold
    # sorted: the variants run, and are reported, in one fixed order
    variant_scores = {
        name: score_on(task, eval_set, variants[name], seed, launch, models)[0]
        for name in sorted(variants)
    }
    # a variant that crashes scores zero on every case, and is caught
    caught = tuple(n for n, s in variant_scores.items() if s < eval_set.threshold)
    return EvalGrading(
        clean_score=clean_score,
        clean_passed=clean_passed,
        variant_scores=variant_scores,
        caught=caught,
        score=len(caught) / len(variants) if clean_passed else 0.0,
        clean_error=error,
    )

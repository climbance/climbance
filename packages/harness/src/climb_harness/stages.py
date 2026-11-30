"""The stages a submission declares, and the noise a stage's removal is
judged against: `concepts/ai-activities/README.md`."""

import ast
import math

from climb_harness.task import AITask

# the stages ablation can remove, per interface, in the order they are removed.
# Each identity is in `driver.IDENTITIES`
STAGES: dict[str, tuple[str, ...]] = {
    "retrieval": ("rewrite", "rerank"),
    "extraction": ("verify", "repair"),
}

# a hidden grading reruns once per stage: set from the first retrieval
# task's grading time, `concepts/ai-activities/README.md`
MAX_STAGES = 3


def declared(task: AITask, code: str) -> list[str]:
    """The interface's stages the code defines at module level."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return []
    bound: set[str] = set()
    for node in tree.body:
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            bound.add(node.name)
        elif isinstance(node, ast.Assign):
            bound |= {t.id for t in node.targets if isinstance(t, ast.Name)}
    return [stage for stage in STAGES.get(task.interface, ()) if stage in bound]


def paired_interval(a: list[float], b: list[float]) -> tuple[float, float]:
    """The 95% interval on the mean of a − b, case by case: the mean ± 1.96
    paired standard errors, the variance over n − 1."""
    differences = [x - y for x, y in zip(a, b, strict=True)]
    n = len(differences)
    centre = math.fsum(differences) / n
    if n < 2:
        return centre, centre
    variance = math.fsum((d - centre) ** 2 for d in differences) / (n - 1)
    half = 1.96 * math.sqrt(variance / n)
    return centre - half, centre + half

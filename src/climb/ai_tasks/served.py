"""The server's grading of both fixed components: `climb ai-task grade`, which
`cli/ai-task-generation/README.md` gives."""

from typing import Any

from climb_harness import Launch, Models, grade, task_from

from climb.ai_tasks.writing import RUNS
from climb.schema import AISet, Component


def gradings(request: dict[str, Any], launch: Launch, models: Models) -> list[dict[str, Any]]:
    """Each component on each set, `RUNS` times, from a request holding the
    task's `task.json` and the code of both components."""
    task = task_from(request["task"])
    found: list[dict[str, Any]] = []
    for component in Component:
        code = request["components"][component.value]
        for which in AISet:
            for run in range(RUNS):
                result = grade(task, code, which.value, launch=launch, models=models)
                found.append(
                    {
                        "component": component.value,
                        "set": which.value,
                        "run": run,
                        "score": result.score,
                        "slice_scores": result.slice_scores,
                        "under_floor": list(result.under_floor),
                        "passed": result.passed,
                        "error": result.error,
                    }
                )
    return found

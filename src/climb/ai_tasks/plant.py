"""A fix task's planted fault: the working component and its variant graded on
a landed task's hidden set. `concepts/ai-task-grading.md`."""

import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from climb_harness import AITask, Grading, Launch, Models, grade, task_from

from climb.ai_tasks.served import Exchange, harness_task, task_json
from climb.ai_tasks.store import AITaskStore
from climb.ids import new_id
from climb.schema import AITask as StoredTask
from climb.schema import AITaskVariant

# each variant of an interface's working component, and the slice its fault
# was planted to fail
FAULTS: dict[str, dict[str, str]] = {"retrieval": {"no_overlap": "split"}}

type Json = dict[str, Any]
# the task and the code of both forms, to each form's hidden grading
type Plant = Callable[[AITask, str, str], Json]


class Unplanted(Exception):
    pass


@dataclass(frozen=True)
class Planted:
    """The working component and its variants, read from the content
    repository's `working.py` and `variants/`."""

    clean: str
    variants: Mapping[str, str]

    @classmethod
    def read(cls, components: Path) -> Planted:
        found = sorted((components / "variants").glob("*.py"))
        return cls((components / "working.py").read_text(), {p.stem: p.read_text() for p in found})


def _scores(grading: Grading) -> Json:
    return {
        "score": grading.score,
        "slice_scores": grading.slice_scores,
        "under_floor": list(grading.under_floor),
        "passed": grading.passed,
        "error": grading.error,
    }


def local_plant(launch: Launch, models: Models) -> Plant:
    def plant(task: AITask, clean: str, variant: str) -> Json:
        return {
            form: _scores(grade(task, code, "hidden", launch=launch, models=models))
            for form, code in (("clean", clean), ("variant", variant))
        }

    return plant


def answered(request: Json, launch: Launch, models: Models) -> Json:
    """The server's end: a request holding the task and `plant`, both forms'
    code."""
    asked = request["plant"]
    return local_plant(launch, models)(task_from(request["task"]), asked["clean"], asked["variant"])


def server_plant(exchange: Exchange) -> Plant:
    def plant(task: AITask, clean: str, variant: str) -> Json:
        request = {"task": task_json(task), "plant": {"clean": clean, "variant": variant}}
        return json.loads(exchange(json.dumps(request).encode()))["plant"]

    return plant


def checked(graded: Json, slice: str) -> None:
    """The gate a variant is stored by: the clean form passes, and the variant
    fails its slice's floor."""
    clean, variant = graded["clean"], graded["variant"]
    for form, found in (("clean", clean), ("variant", variant)):
        if found["error"]:
            raise Unplanted(f"the {form} form failed: {found['error'][:300]}")
    if not clean["passed"]:
        raise Unplanted(f"the clean form fails the task, under {clean['under_floor']}")
    if slice not in variant["under_floor"]:
        raise Unplanted(f"the variant clears {slice!r}, at {variant['slice_scores'].get(slice)}")


def planted(
    store: AITaskStore,
    plant: Plant,
    task: StoredTask,
    forms: Planted,
    say: Callable[[str], None],
) -> list[AITaskVariant]:
    """Grades each variant the task lacks with its clean form, and stores each
    the gate admits. A refusal is said and stores nothing, so a later run
    plants it again."""
    faults = FAULTS.get(task.interface, {})
    held = {v.name for v in store.variants(task.id)}
    harnessed = harness_task(task, store.cases(task.id))
    stored: list[AITaskVariant] = []
    for name in sorted(set(forms.variants) & set(faults) - held):
        slice = faults[name]
        try:
            graded = plant(harnessed, forms.clean, forms.variants[name])
            checked(graded, slice)
        except Exception as failed:
            say(f"{task.id}: {name} not planted: {failed}")
            continue
        clean, variant = graded["clean"], graded["variant"]
        one = AITaskVariant(
            id=new_id(),
            created_at=datetime.now(UTC),
            ai_task_id=task.id,
            name=name,
            slice=slice,
            code=forms.variants[name],
            clean_code=forms.clean,
            score=variant["score"],
            slice_scores=variant["slice_scores"],
            clean_score=clean["score"],
            clean_slice_scores=clean["slice_scores"],
        )
        store.planted(one)
        stored.append(one)
        say(
            f"{task.id}: {name} planted, {slice} {variant['slice_scores'][slice]:.3f} "
            f"against {clean['slice_scores'][slice]:.3f} clean"
        )
    return stored

"""The server's grading of both fixed components: `climb ai-task grade`, and the
laptop's end of it over SSH. `cli/ai-task-generation/README.md` gives both."""

import json
import subprocess
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from functools import partial
from typing import Any

from climb_harness import AITask, Case, Generator, Grading, Launch, Models, grade, task_from

from climb.ai_tasks.landing_generation import live_generation, replayed
from climb.calls import Transport
from climb.schema import AISet, AITaskCase, Component, Configuration
from climb.schema import AITask as StoredTask
from climb.schema.ai_task import LandingCall

RUNS = 2

type Json = dict[str, Any]
# the request in, the reply out: `ssh` to the grader key, or a fake in a test
type Exchange = Callable[[bytes], bytes]


def gradings(
    request: Json, launch: Launch, models: Models | None, live: Generator | None = None
) -> list[Json]:
    """Each component on each set, `RUNS` times, from a request holding the
    task's `task.json` and the code of both components."""
    task = task_from(request["task"])
    found: list[Json] = []
    for component in Component:
        code = request["components"][component.value]
        for which in AISet:
            run_one = partial(grade, task, code, which.value, launch=launch, models=models)
            for run, result in enumerate(replayed(run_one, live)):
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
                        **tokens_of(result),
                    }
                )
    return found


def hosted_gradings(
    request: Json, launch: Launch, models: Models | None, transport: Transport
) -> Json:
    configuration = Configuration.model_validate(request["generation"])
    calls: list[LandingCall] = []
    live = live_generation(transport, configuration, calls)
    try:
        reply: Json = {"gradings": gradings(request, launch, models, live)}
    except Exception as failed:
        reply = {"error": f"{type(failed).__name__}: {failed}"[:2000]}
    return reply | {"calls": [one.model_dump(mode="json") for one in calls]}


def tokens_of(result: Grading) -> Json:
    return {
        "tokens": result.tokens,
        "most_tokens": result.most_tokens,
        "index_tokens": result.index_tokens,
        "over_budget": result.over_budget,
        "index_over_budget": result.index_over_budget,
    }


def harness_task(task: StoredTask, cases: Sequence[AITaskCase]) -> AITask:
    return AITask(
        id=task.id,
        interface=task.interface,
        metric=task.metric,
        metric_params=task.metric_params,
        interface_params=task.interface_params,
        bar=task.bar,
        floors=task.floors,
        token_budget=task.token_budget,
        index_budget=task.index_budget,
        # in id order, as the landing's grading read them
        documents=tuple({"id": id, "text": task.documents[id]} for id in sorted(task.documents)),
        schema=tuple(task.extraction_schema or ()),
        cases=tuple(
            Case(id=c.id, input=c.input, expected=tuple(c.expected), slice=c.slice, set=c.set.value)
            for c in cases
        ),
    )


def task_json(task: AITask) -> Json:
    """The task as a `task.json` holds it, which `task_from` reads back."""
    return {
        "id": task.id,
        "interface": task.interface,
        "interface_params": task.interface_params,
        "metric": {"name": task.metric, **task.metric_params},
        "bar": task.bar,
        "floors": task.floors,
        "token_budget": task.token_budget,
        "index_budget": task.index_budget,
        "documents": list(task.documents),
        "schema": list(task.schema),
        "cases": [
            {
                "id": c.id,
                "input": c.input,
                "expected": list(c.expected),
                "slice": c.slice,
                "set": c.set,
            }
            for c in task.cases
        ],
    }


def over_ssh(destination: list[str]) -> Exchange:
    """`ssh` to the grader key's forced command, which reads no command."""

    def exchange(request: bytes) -> bytes:
        done = subprocess.run(
            # keepalives: a session the server dropped, as a deploy does, fails
            # here rather than hanging
            [
                "ssh",
                "-T",
                "-o",
                "BatchMode=yes",
                "-o",
                "ServerAliveInterval=30",
                "-o",
                "ServerAliveCountMax=4",
                *destination,
            ],
            input=request,
            capture_output=True,
            check=False,
        )
        if done.returncode != 0:
            raise RuntimeError(f"the server's grading failed: {done.stderr.decode()[-2000:]}")
        return done.stdout

    return exchange


@dataclass
class ServerGrades:
    """The writing's `Grade`, answered from one server exchange per task: the
    first call sends both components, and each later call reads the reply."""

    reference: str
    baseline: str
    exchange: Exchange
    generation: Configuration | None = None
    save_calls: Callable[[list[LandingCall]], None] | None = None
    calls: dict[str, list[LandingCall]] = field(default_factory=dict[str, list[LandingCall]])
    replies: dict[str, list[Json]] = field(default_factory=dict[str, list[Json]])
    asked: dict[tuple[str, str, str], int] = field(default_factory=dict[tuple[str, str, str], int])

    def __call__(self, task: AITask, code: str, which: str) -> Grading:
        if task.id not in self.replies:
            request = {
                "task": task_json(task),
                "components": {"reference": self.reference, "baseline": self.baseline},
            }
            if self.generation is not None:
                request["generation"] = self.generation.model_dump(mode="json")
            reply = json.loads(self.exchange(json.dumps(request).encode()))
            if self.generation is not None:
                calls = [LandingCall.model_validate(one) for one in reply["calls"]]
                if self.save_calls is not None:
                    self.save_calls(calls)
                self.calls[task.id] = [one for one in calls if one.call.response is not None]
            if error := reply.get("error"):
                raise RuntimeError(error)
            self.replies[task.id] = reply["gradings"]
        component = "reference" if code == self.reference else "baseline"
        key = (task.id, component, which)
        run = self.asked.get(key, 0)
        self.asked[key] = run + 1
        found = next(
            g
            for g in self.replies[task.id]
            if (g["component"], g["set"], g["run"]) == (component, which, run)
        )
        return Grading(
            set="hidden" if which == "hidden" else "visible",
            score=found["score"],
            slice_scores=found["slice_scores"],
            under_floor=tuple(found["under_floor"]),
            passed=found["passed"],
            cases=None,
            error=found["error"],
            tokens=found["tokens"],
            most_tokens=found["most_tokens"],
            index_tokens=found["index_tokens"],
            over_budget=found["over_budget"],
            index_over_budget=found["index_over_budget"],
        )

import argparse
import json
import os
import random
import shlex
import sys
from pathlib import Path

from climb_harness import AITask as HarnessTask
from climb_harness import Grading, grade, launch_locally
from climb_harness.pins import EMBEDDER, RERANKER
from climb_harness.serve import RemoteModels

from climb.ai_tasks import AIDraftStore, AIOutcomeLog, AITaskStore, Fixed, Writing, new_draft
from climb.ai_tasks.decision import (
    DECISIONS,
    Measuring,
    Unmeasured,
    answered,
    local_measure,
    measured,
    server_measure,
)
from climb.ai_tasks.extraction import GENERATION, ExtractionWriting
from climb.ai_tasks.plant import Plant, Planted, local_plant, planted, server_plant
from climb.ai_tasks.plant import answered as plant_answered
from climb.ai_tasks.served import ServerGrades, gradings, hosted_gradings, over_ssh
from climb.ai_tasks.writing import Grade
from climb.calls import CallLog
from climb.cli.flags import command
from climb.cli.transport import routed_transport
from climb.cli.transport import transport as router_transport
from climb.runner.ai import through_broker
from climb.runner.remote import BROKER
from climb.schema import AITaskKind, AITaskStatus, AIWritingState
from climb.schema.ai_task import LandingCall
from climb.storage import Database

# the model server: `python -m climb_harness.local` on Python 3.14, on the
# laptop or as the server's `models` service
MODELS = "CLIMB_HARNESS_MODELS"
# the server's grading: `ssh`'s options and destination for the grader key, such
# as `-i ~/.ssh/climb-grade grader@<host>`. Named, it wins over MODELS
GRADER = "CLIMB_GRADER"
DONE = {AIWritingState.LANDED, AIWritingState.REJECTED}


def ai_task_arguments(
    sub: argparse._SubParsersAction[argparse.ArgumentParser],  # pyright: ignore[reportPrivateUsage]
) -> None:
    parser = command(sub, "ai-task", "write AI tasks and land them, graded by the harness")
    action = parser.add_subparsers(dest="action", required=True)
    generate = action.add_parser("generate", help="write AI tasks, one at a time")
    generate.add_argument(
        "--kind", choices=[k.value for k in AITaskKind], default="retrieval", help="the task kind"
    )
    generate.add_argument("--count", type=int, default=1, help="how many tasks to write")
    generate.add_argument("--resume", action="store_true", help="carry every held AI draft forward")
    generate.add_argument("--drafts", action="store_true", help="list the AI drafts by state")
    generate.add_argument(
        "--components",
        help="the directory holding the fixed reference.py and baseline.py; "
        "content/ai-tasks/<kind> by default",
    )
    generate.add_argument("--workers", type=int, default=4, help="calls in flight at once")
    generate.add_argument(
        "--token-budget", type=int, help="the most tokens a case may spend; none is no budget"
    )
    generate.add_argument(
        "--index-budget", type=int, help="the most tokens the indexing pass may spend"
    )
    action.add_parser(
        "grade",
        help="grade both components on both sets, or measure a design decision: "
        "the request on standard input, JSON out",
    )
    action.add_parser(
        "measure",
        help="measure the design decision of each landed task that has no key yet",
    )
    plant = action.add_parser(
        "plant",
        help="grade the working component and each variant on every landed task lacking it",
    )
    plant.add_argument(
        "--components",
        default="content/ai-tasks/retrieval",
        help="the directory holding working.py and variants/",
    )


def served(parser: argparse.ArgumentParser) -> None:
    url = os.environ.get(MODELS)
    if not url:
        parser.exit(2, f"ai-task grade: {MODELS} names no model server\n")
    # the server's API names the broker; the laptop runs the driver locally
    broker = os.environ.get(BROKER)
    launch = through_broker(broker) if broker else launch_locally
    request = json.load(sys.stdin)
    models = RemoteModels(url)
    if "plant" in request:
        reply: dict[str, object] = {"plant": plant_answered(request, launch, models)}
    elif "measure" in request:
        try:
            reply = {"measure": answered(request, launch, models)}
        except Unmeasured as refused:
            reply = {"refused": str(refused)}
    elif "generation" in request:
        args = argparse.Namespace(command="ai-task grade")
        reply = hosted_gradings(request, launch, models, router_transport(args, parser))
    else:
        reply = {"gradings": gradings(request, launch, models)}
    json.dump(reply, sys.stdout)
    sys.stdout.write("\n")


def measuring(grader: str | None, url: str | None) -> Measuring:
    if grader:
        return Measuring(server_measure(over_ssh(shlex.split(grader))))
    assert url
    return Measuring(local_measure(launch_locally, RemoteModels(url)))


def measure_landed(root: Database, measure: Measuring) -> None:
    """Each live task with no key for its design decision, measured in turn."""
    store = AITaskStore(root)
    keyed = {(m.ai_task_id, m.stage) for m in store.measures()}
    for task in store.tasks():
        stage = DECISIONS.get(task.interface)
        if task.status is AITaskStatus.CREATED and stage and (task.id, stage) not in keyed:
            measured(store, measure, task, store.cases(task.id), print)


def planting(grader: str | None, url: str | None) -> Plant:
    if grader:
        return server_plant(over_ssh(shlex.split(grader)))
    assert url
    return local_plant(launch_locally, RemoteModels(url))


def plant_landed(root: Database, plant: Plant, components: Path) -> None:
    store = AITaskStore(root)
    forms = Planted.read(components)
    for task in store.tasks():
        if task.status is AITaskStatus.CREATED:
            planted(store, plant, task, forms, print)


def landing_grade(grader: str | None, url: str | None, fixed: Fixed) -> Grade:
    if grader:
        return ServerGrades(fixed.reference, fixed.baseline, over_ssh(shlex.split(grader)))
    assert url
    models = RemoteModels(url)

    def graded(task: HarnessTask, code: str, which: str) -> Grading:
        return grade(task, code, "hidden" if which == "hidden" else "visible", models=models)

    return graded


def ai_task(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    if args.action == "grade":
        return served(parser)
    drafts = AIDraftStore(root)
    if args.action == "generate" and args.drafts:
        for draft in drafts.all():
            counted = sum(1 for c in [*draft.cases, *draft.extraction] if c.dropped is None)
            reason = draft.gate or draft.held or ""
            print(f"{draft.id}  {draft.state:<9}  {counted:>3} cases  {reason}")
        return
    grader, url = os.environ.get(GRADER), os.environ.get(MODELS)
    if args.action == "generate" and args.kind == AITaskKind.EXTRACTION:
        return generate_extraction(args, parser, root, grader)
    if not grader and not url:
        parser.exit(2, f"ai-task: neither {GRADER} nor {MODELS} names the landing grading\n")
    if args.action == "measure":
        return measure_landed(root, measuring(grader, url))
    if args.action == "plant":
        return plant_landed(root, planting(grader, url), Path(args.components))
    components = Path(args.components or "content/ai-tasks/retrieval")
    fixed = Fixed(
        reference=(components / "reference.py").read_text(),
        baseline=(components / "baseline.py").read_text(),
        models={"embedder": EMBEDDER.digest, "reranker": RERANKER.digest},
    )
    resolved, transport = routed_transport(
        args, parser, {"corpus": fixed.corpus, "queries": fixed.queries, "key": fixed.key}
    )
    fixed = Fixed(
        fixed.reference,
        fixed.baseline,
        fixed.models,
        corpus=resolved["corpus"],
        queries=resolved["queries"],
        key=resolved["key"],
    )
    graded = landing_grade(grader, url, fixed)
    writing = Writing(
        transport=transport,
        log=CallLog(root),
        drafts=drafts,
        tasks=AITaskStore(root),
        outcomes=AIOutcomeLog(root),
        fixed=fixed,
        grade=graded,
        workers=args.workers,
        measuring=measuring(grader, url),
    )
    if args.resume:
        for draft in drafts.all():
            if draft.state not in DONE and draft.kind is AITaskKind.RETRIEVAL:
                writing.write(draft)
        return
    # one at a time: each corpus call is shown the settings landed before it
    for _ in range(args.count):
        seed = random.SystemRandom().randrange(1 << 31)
        writing.write(new_draft(seed, args.token_budget, args.index_budget))


def generate_extraction(
    args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database, grader: str | None
) -> None:
    components = Path(args.components or "content/ai-tasks/extraction")
    fixed = Fixed(
        reference=(components / "reference.py").read_text(),
        baseline=(components / "baseline.py").read_text(),
        models={},
        generation=GENERATION,
    )
    configurations = {"corpus": fixed.corpus, "key": fixed.key}
    if not grader:
        configurations["generation"] = GENERATION
    resolved, transport = routed_transport(args, parser, configurations)
    fixed = Fixed(
        fixed.reference,
        fixed.baseline,
        fixed.models,
        corpus=resolved["corpus"],
        key=resolved["key"],
        generation=GENERATION,
    )
    log = CallLog(root)

    def local_exchange(body: bytes) -> bytes:
        reply = hosted_gradings(json.loads(body), launch_locally, None, transport)
        return json.dumps(reply).encode()

    def save_calls(calls: list[LandingCall]) -> None:
        with root.transaction():
            for one in calls:
                log.append(one.call)

    grade = ServerGrades(
        fixed.reference,
        fixed.baseline,
        over_ssh(shlex.split(grader)) if grader else local_exchange,
        generation=fixed.generation,
        save_calls=save_calls,
    )
    drafts = AIDraftStore(root)
    writing = ExtractionWriting(
        transport=transport,
        log=log,
        drafts=drafts,
        tasks=AITaskStore(root),
        outcomes=AIOutcomeLog(root),
        fixed=fixed,
        grade=grade,
        workers=args.workers,
    )
    if args.resume:
        for draft in drafts.all():
            if draft.state not in DONE and draft.kind is AITaskKind.EXTRACTION:
                writing.write(draft)
        return
    for _ in range(args.count):
        seed = random.SystemRandom().randrange(1 << 31)
        writing.write(new_draft(seed, args.token_budget, None, AITaskKind.EXTRACTION))

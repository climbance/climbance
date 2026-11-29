import argparse
import os
import random
from pathlib import Path

from climb_harness import AITask as HarnessTask
from climb_harness import grade
from climb_harness.pins import EMBEDDER, RERANKER
from climb_harness.serve import RemoteModels

from climb.ai_tasks import AIDraftStore, AIOutcomeLog, AITaskStore, Fixed, Writing, new_draft
from climb.calls import CallLog
from climb.cli.flags import command
from climb.cli.transport import routed_transport
from climb.schema import AIWritingState
from climb.storage import Database

# the laptop's grading: the local models served by `python -m
# climb_harness.local` on Python 3.14, and the driver in a local subprocess
MODELS = "CLIMB_HARNESS_MODELS"
DONE = {AIWritingState.LANDED, AIWritingState.REJECTED}


def ai_task_arguments(
    sub: argparse._SubParsersAction[argparse.ArgumentParser],  # pyright: ignore[reportPrivateUsage]
) -> None:
    parser = command(sub, "ai-task", "write AI tasks and land them, graded by the harness")
    action = parser.add_subparsers(dest="action", required=True)
    generate = action.add_parser("generate", help="write retrieval tasks, one at a time")
    generate.add_argument("--count", type=int, default=1, help="how many tasks to write")
    generate.add_argument("--resume", action="store_true", help="carry every held AI draft forward")
    generate.add_argument("--drafts", action="store_true", help="list the AI drafts by state")
    generate.add_argument(
        "--components",
        default="content/ai-tasks/retrieval",
        help="the directory holding the fixed reference.py and baseline.py",
    )
    generate.add_argument("--workers", type=int, default=4, help="calls in flight at once")


def ai_task(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    drafts = AIDraftStore(root)
    if args.drafts:
        for draft in drafts.all():
            counted = sum(1 for c in draft.cases if c.dropped is None)
            reason = draft.gate or draft.held or ""
            print(f"{draft.id}  {draft.state:<9}  {counted:>3} cases  {reason}")
        return
    url = os.environ.get(MODELS)
    if not url:
        parser.exit(2, f"ai-task: {MODELS} names no model server for the landing grading\n")
    components = Path(args.components)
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
    models = RemoteModels(url)

    def graded(task: HarnessTask, code: str, which: str):
        return grade(task, code, "hidden" if which == "hidden" else "visible", models=models)

    writing = Writing(
        transport=transport,
        log=CallLog(root),
        drafts=drafts,
        tasks=AITaskStore(root),
        outcomes=AIOutcomeLog(root),
        fixed=fixed,
        grade=graded,
        workers=args.workers,
    )
    if args.resume:
        for draft in drafts.all():
            if draft.state not in DONE:
                writing.write(draft)
        return
    # one at a time: each corpus call is shown the settings landed before it
    for _ in range(args.count):
        writing.write(new_draft(random.SystemRandom().randrange(1 << 31)))

"""The module check: every rule `docs/authoring/rules.md` tags *check*, over
one module's files."""

import concurrent.futures as cf
import json
import os
from dataclasses import dataclass, field
from pathlib import Path

from climb.knowledge.authoring.concept_rules import filed, records, shared, taught
from climb.knowledge.authoring.course import Report, load
from climb.knowledge.authoring.designs import designs
from climb.knowledge.authoring.drills import drills
from climb.knowledge.authoring.execution import Runs
from climb.knowledge.authoring.judging import judged
from climb.knowledge.authoring.layout import box_drawing, text_fences, widths
from climb.knowledge.authoring.lessons import lessons_run
from climb.knowledge.authoring.likeness import overlaps
from climb.knowledge.authoring.model_checks import checked
from climb.knowledge.authoring.pairing import paired
from climb.knowledge.authoring.prose import prose
from climb.knowledge.authoring.quotes import quoted
from climb.knowledge.authoring.repeats import repeats
from climb.knowledge.authoring.sampling import sampled
from climb.knowledge.authoring.snippets import interpreters, snippets, versions
from climb.knowledge.authoring.static import (
    centres,
    choices,
    concept_shape,
    core_budget,
    coverage,
    kinds,
    lesson_links,
    library_versions,
    open_questions,
    positions,
    question_shape,
    replies,
    reused_ids,
    verdicts,
)
from climb.knowledge.authoring.tools import tool_outputs, transcripts
from climb.knowledge.authoring.tracing import traced
from climb.knowledge.authoring.witnesses import witnesses
from climb.knowledge.check import refusals
from climb.knowledge.files import read_module

# kept beside the module, and gitignored by the content repository
CACHE = ".check-cache.json"
STATIC = (
    choices,
    kinds,
    question_shape,
    concept_shape,
    core_budget,
    positions,
    library_versions,
    open_questions,
    overlaps,
    repeats,
    lesson_links,
    text_fences,
    box_drawing,
    widths,
    reused_ids,
)
# a module written by concept files each question by its concept, where
# another files it in the coverage map: docs/authoring/concepts.md
BY_CONCEPT = (records, quoted, taught, prose, filed, replies, shared, verdicts, centres, checked)


@dataclass
class Checked:
    report: Report
    # how many of each kind of run, in the order they ran
    ran: dict[str, int] = field(default_factory=dict[str, int])
    executed: int = 0


def check(
    root: Path,
    *,
    cards: Path | None = None,
    run: bool = True,
    other_versions: bool = True,
    fresh: bool = False,
) -> Checked:
    course = load(root)
    kept = root / CACHE
    runs = Runs(json.loads(kept.read_text()) if kept.exists() and not fresh else None)
    checked = Checked(Report())
    report, ran = checked.report, checked.ran
    if run:
        with cf.ThreadPoolExecutor(os.cpu_count()) as pool:
            others = interpreters(course, report) if other_versions else {}
            here = snippets(course, report, pool, runs)
            ran["snippets"] = len(here)
            ran["lesson blocks"] = lessons_run(course, report, pool, runs, others)
            ran["tool outputs"] = tool_outputs(course, report, pool, runs) + transcripts(
                course, report, runs
            )
            if other_versions:
                ran["runs on other interpreters"] = versions(
                    course, report, pool, runs, here, others
                )
            ran["drill keys"] = sum(
                one(course, report, pool, runs) for one in (drills, judged, traced, sampled)
            )
            if course.concepts:
                # the core's analytic checks run before any witness
                ran["design witness runs"] = designs(course, report, pool, runs)
                ran["witness runs"] = witnesses(course, report, pool, runs, others)
        kept.write_text(json.dumps(runs.cache))
    for rule in STATIC + (BY_CONCEPT if course.concepts else (records, coverage)):
        rule(course, report)
    # a module the check passes is one the seed takes
    source = read_module(root)
    for line in refusals(source):
        if line not in source.unread:
            report.error(0, "seed", line)
    pairing = paired(source, cards or root.parent.parent / "cards")
    for line in pairing.errors:
        report.error(0, "graph", line)
    for line in pairing.unnamed:
        report.warn(0, "cards", line)
    checked.executed = len(runs.executed)
    return checked

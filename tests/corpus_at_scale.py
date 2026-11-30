"""A synthetic corpus and content at the size of prod's on 2026-11-30, for the
budget test in `test_load_budget.py`."""

import json
from datetime import UTC, datetime
from pathlib import Path
from random import Random
from typing import Any

from helpers import CONFIGURATION, PROMPT_HASH
from matching import seeded
from sqlalchemy import insert

from climb.knowledge import read_module, refusals, seed_module
from climb.storage import Database, metadata
from climb.techniques import codes

PROBLEMS = 1088
RETIRED = 55
NAIVES = 876
CLAIMS = 1253
MATCHED = 1610
MATCHES = 5275
RATED = 133
DRAWS = 6
JUDGEMENT_ITEMS = 402
CARDS = 29
TEMPLATES = 5
TEMPLATE_CASES = 6
REQUIREMENTS = 21
MODULES = 3
SUBTOPICS = 44
QUESTIONS = 22
STATEMENT = 1450
CODE = 700
BRIEF = 3200
QUESTION_BODY = 1400
LESSON = 4900

T0 = datetime(2026, 11, 1, tzinfo=UTC)


def padded(words: str, length: int) -> str:
    return (words + " ") * (length // (len(words) + 1) + 1)


def code(name: str) -> str:
    body = "".join(f"    x{n} = len(xs) + {n}\n" for n in range(CODE // 24))
    return f"def {name}(xs):\n{body}    return len(xs)\n"


def built(root: Database, tmp_path: Path) -> None:
    rng = Random(0)
    techniques = sorted(codes())
    cards = seeded(root, *(_card(n, techniques[n], rng) for n in range(CARDS)))
    templates = [one.id for card in cards for one in card.templates]
    with root.begin() as conn:
        _corpus(conn, rng, techniques, templates)
    for n in range(MODULES):
        source = read_module(_module(tmp_path / f"module-{n}"))
        assert refusals(source) == []
        seed_module(source, root=root)


def _card(n: int, technique: str, rng: Random) -> dict[str, Any]:
    requires = []
    if 0 < n <= REQUIREMENTS:
        below = rng.randrange(n)
        requires = [{"card": f"card-{below}", "template": "form-0", "used_by": "form-0"}]
    return {
        "slug": f"card-{n}",
        "technique": technique,
        "module": "algo",
        "title": f"Card {n}",
        "trigger": padded("when the input asks for it", 180),
        "brief": padded("Grow the window, then shrink it.", BRIEF),
        "templates": [
            {
                "slug": f"form-{k}",
                "title": f"Form {k}",
                "trigger": padded("when the cue holds", 180),
                "code": code("solve"),
                "speedup": False,
                "cases": [{"args": [[c, k]], "expected": 2} for c in range(TEMPLATE_CASES)],
            }
            for k in range(TEMPLATES)
        ],
        "selector": {"technique": technique, "size": 5},
        "requires": requires,
    }


def _corpus(conn, rng: Random, techniques: list[str], templates: list[str]) -> None:
    rows: dict[str, list[dict[str, Any]]] = {name: [] for name in TABLES}

    def call(id: str) -> str:
        rows["calls"].append(
            {
                "id": id,
                "created_at": T0,
                "model": CONFIGURATION.model,
                "effort": CONFIGURATION.effort,
                "pin": CONFIGURATION.pin,
                "temperature": CONFIGURATION.temperature,
                "prompt": "a prompt",
                "prompt_hash": PROMPT_HASH,
                "response": "{}",
            }
        )
        return id

    machine = {"created_at": T0, "prompt_hash": PROMPT_HASH}
    canonicals = []
    for n in range(PROBLEMS):
        problem = f"p-{n:04d}"
        rows["problems"].append(
            machine
            | {
                "id": problem,
                "call_id": call(f"c-{problem}"),
                "title": f"Problem {n}",
                "statement": padded("Given a list of readings, return the count.", STATEMENT),
                "target_technique": rng.choice(techniques),
                "status": "retired" if n < RETIRED else "created",
                "retired_reason": "defective" if n < RETIRED else None,
            }
        )
        roles = ["canonical", "reference"] + (["naive"] if n < NAIVES else [])
        for role in roles:
            solution = f"s-{problem}-{role}"
            rows["solutions"].append(
                machine
                | {
                    "id": solution,
                    "call_id": call(f"c-{solution}"),
                    "problem_id": problem,
                    "role": role,
                    "code": code("solve"),
                }
            )
        canonicals.append(f"s-{problem}-canonical")
    for n in range(CLAIMS):
        claim = f"sc-{n:04d}"
        rows["solution_claims"].append(
            machine
            | {
                "id": claim,
                "call_id": call(f"c-{claim}"),
                "solution_id": canonicals[n % PROBLEMS],
                "techniques": rng.sample(techniques, 2),
                "source": "classifier",
                "informed_by": [],
            }
        )
    for n in range(MATCHES):
        match = f"tm-{n:04d}"
        rows["template_matches"].append(
            machine
            | {
                "id": match,
                "call_id": call(f"c-{match}"),
                "template_id": rng.choice(templates),
                "solution_id": rng.choice(canonicals),
                "matched": n < MATCHED,
                "source": "classifier",
                "informed_by": [],
            }
        )
    rows["difficulty_corrections"].append(CORRECTION)
    for n in range(RATED):
        problem = f"p-{n * 8:04d}"
        rating = f"dr-{n:04d}"
        rows["difficulty_ratings"].append(
            {
                "id": rating,
                "created_at": T0,
                "problem_id": problem,
                "score": 800.0 + 10 * n,
                "deviation": 150.0,
                "source": "judge",
                "correction_id": CORRECTION["id"],
            }
        )
        for k in range(DRAWS):
            draw = f"dd-{n:04d}-{k}"
            rows["difficulty_draws"].append(
                machine
                | {"id": draw, "call_id": call(f"c-{draw}"), "problem_id": problem, "judged": 1200}
            )
            rows["difficulty_rating_draws"].append(
                {"rating_id": rating, "position": k, "draw_id": draw}
            )
    for n in range(JUDGEMENT_ITEMS):
        rows["judgement_items"].append(
            {
                "id": f"ji-{n:04d}",
                "created_at": T0,
                "template_id": templates[n % len(templates)],
                "form_digest": "digest",
                "code": code("solve"),
                "clean": True,
                "case_expected": None,
                "returned": None,
                "status": "served",
            }
        )
    for name in TABLES:
        table = metadata.tables[name]
        conn.execute(
            insert(table), [{k: v for k, v in row.items() if k in table.c} for row in rows[name]]
        )


# in the order their foreign keys allow
TABLES = (
    "calls",
    "problems",
    "solutions",
    "solution_claims",
    "template_matches",
    "difficulty_corrections",
    "difficulty_ratings",
    "difficulty_draws",
    "difficulty_rating_draws",
    "judgement_items",
)

CORRECTION = {
    "id": "correction-1",
    "created_at": T0,
    "anchor_set": "anchors",
    "model": "a-model",
    "effort": "medium",
    "pin": "a-pin",
    "instructions_hash": "instructions",
    "draws": DRAWS,
    "intercept": 0.0,
    "slope": 1.0,
    "anchors_fitted": 40,
    "anchors_held_out": 10,
    "held_out_spearman": 0.8,
    "held_out_mean_error": 150.0,
    "deviation": 150.0,
}


def _module(base: Path) -> Path:
    topics = [f"topic-{t}" for t in range(4)]
    subs = {topic: [f"{topic}-sub-{s}" for s in range(SUBTOPICS // 4)] for topic in topics}
    course = [
        f'title = "{base.name}"',
        "pass_ratio = 0.8",
        'kinds = ["concept"]',
        "code_kinds = []",
    ]
    graph = ["format = 2"]
    (base / "lessons").mkdir(parents=True)
    for t, topic in enumerate(topics):
        course += ["", "[[topic]]", f'slug = "{topic}"', f"tier = {t + 1}", f'title = "{topic}"']
        course.append(f"subs = {json.dumps(subs[topic])}")
        (base / "banks" / topic).mkdir(parents=True)
        for sub in subs[topic]:
            bank = []
            for level in range(4):
                lesson = f"{sub}-{level}"
                graph += [
                    "",
                    f"[lesson.{lesson}]",
                    f'title = "{lesson}"',
                    f'file = "lessons/{lesson}.md"',
                    f'teaches = ["{sub}@{level}"]',
                ]
                (base / "lessons" / f"{lesson}.md").write_text(
                    f"# {lesson}\n\n" + padded("A name points at a value.", LESSON) + "\n"
                )
            for q in range(QUESTIONS):
                bank += [
                    "[[q]]",
                    f'id = "{sub}-{q}"',
                    'kind = "concept"',
                    f"level = {q % 4}",
                    f'prompt = "{padded("Which of these holds?", 117).strip()}"',
                    'choices = ["one", "two", "three"]',
                    'answer = ["B"]',
                    'why = ["not this", "this", "not this"]',
                    'explain = "The second holds."',
                    f'lesson = "{sub}-{q % 4}"',
                    "[q.detail]",
                    f'mechanism = "{padded("It holds by construction.", QUESTION_BODY).strip()}"',
                    "",
                ]
            (base / "banks" / topic / f"{sub}.toml").write_text("\n".join(bank))
    (base / "course.toml").write_text("\n".join(course) + "\n")
    (base / "graph.toml").write_text("\n".join(graph) + "\n")
    return base

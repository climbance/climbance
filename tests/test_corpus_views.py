from datetime import timedelta
from random import Random
from typing import Any

import pytest
from corpus_at_scale import CORRECTION
from helpers import PROMPT_HASH, T0
from matching import card, seeded, template
from sqlalchemy import event, insert, select, update

from climb.ladder import Corpus
from climb.matches import MatchLog
from climb.problems.views import (
    refreshed,
    retired_problems,
    served_problem_codes,
    served_problems,
    template_problems,
)
from climb.ratings import RatingLog, standing_ratings
from climb.schema import ProblemDifficulty, band
from climb.solution_claims import load_problems
from climb.solutions import SolutionLog
from climb.storage import metadata
from climb.techniques import codes, with_ancestors

CODES = sorted(codes())[:6]
# few instants, so writers tie on `created_at` and the append order decides
TIMES = [T0 + timedelta(hours=n) for n in range(3)]


def rows(conn, table: str, *records: dict[str, Any]) -> None:
    columns = metadata.tables[table].c
    conn.execute(
        insert(metadata.tables[table]),
        [{k: v for k, v in one.items() if k in columns} for one in records],
    )


def machine(source: str) -> dict[str, Any]:
    if source == "classifier":
        return {"source": source, "call_id": "call-1", "prompt_hash": PROMPT_HASH}
    return {"source": source}


def problem(id: str, **overrides) -> dict[str, Any]:
    return {
        "id": id,
        "created_at": T0,
        "call_id": "call-1",
        "prompt_hash": PROMPT_HASH,
        "title": id,
        "statement": "Return the count.",
        "target_technique": CODES[0],
        "difficulty": "medium",
        "status": "created",
    } | overrides


def solution(id: str, problem_id: str, role: str = "canonical") -> dict[str, Any]:
    return {
        "id": id,
        "created_at": T0,
        "call_id": "call-1",
        "prompt_hash": PROMPT_HASH,
        "problem_id": problem_id,
        "role": role,
        "code": "def solve(xs):\n    return len(xs)\n",
    }


def claim(id: str, solution_id: str, source: str, at, techniques: list[str]) -> dict[str, Any]:
    return {
        "id": id,
        "created_at": at,
        "solution_id": solution_id,
        "techniques": techniques,
        "informed_by": [],
    } | machine(source)


def match(id: str, template_id: str, solution_id: str, source: str, at, matched: bool) -> dict:
    return {
        "id": id,
        "created_at": at,
        "template_id": template_id,
        "solution_id": solution_id,
        "matched": matched,
        "informed_by": [],
    } | machine(source)


def rating(id: str, problem_id: str, source: str, at, score: float) -> dict[str, Any]:
    judged = {"correction_id": CORRECTION["id"], "deviation": 150.0} if source == "judge" else {}
    return {
        "id": id,
        "created_at": at,
        "problem_id": problem_id,
        "score": score,
        "source": source,
    } | judged


def a_corpus(database, rng: Random) -> None:
    """Problems with one or two canonicals and a reference, some retired, and
    claims, matches and ratings by every writer at tied instants."""
    cards = seeded(
        database,
        card("c-a", templates=[template("form-a"), template("form-b")]),
        card("c-b", technique=CODES[1], templates=[template("form-c")]),
    )
    templates = [one.id for c in cards for one in c.templates]
    with database.begin() as conn:
        rows(conn, "difficulty_corrections", CORRECTION)
        for n in range(40):
            id = f"p{n}"
            retired = n % 7 == 0
            rows(
                conn,
                "problems",
                problem(
                    id,
                    status="retired" if retired else "created",
                    retired_reason="defective" if retired else None,
                    difficulty=rng.choice(["easy", "medium", "hard"]),
                ),
            )
            solved = [f"{id}-c0", *([f"{id}-c1"] if n % 3 == 0 else [])]
            rows(conn, "solutions", *(solution(one, id) for one in solved))
            rows(conn, "solutions", solution(f"{id}-r", id, "reference"))
            for k in range(rng.randrange(4)):
                rows(
                    conn,
                    "solution_claims",
                    claim(
                        f"{id}-sc{k}",
                        rng.choice([*solved, f"{id}-r"]),
                        rng.choice(["classifier", "user"]),
                        rng.choice(TIMES),
                        rng.sample(CODES, rng.randrange(3)),
                    ),
                )
            for k in range(rng.randrange(5)):
                rows(
                    conn,
                    "template_matches",
                    match(
                        f"{id}-m{k}",
                        rng.choice(templates),
                        rng.choice([*solved, f"{id}-r"]),
                        rng.choice(["classifier", "generator", "user"]),
                        rng.choice(TIMES),
                        rng.random() < 0.6,
                    ),
                )
            for k in range(rng.randrange(3)):
                source = rng.choice(["judge", "user"])
                at = rng.choice(TIMES)
                rows(
                    conn,
                    "difficulty_ratings",
                    rating(f"{id}-dr{k}", id, source, at, rng.uniform(600, 2400)),
                )
                if source == "judge":
                    draw = {"id": f"{id}-dd{k}", "created_at": at, "problem_id": id, "judged": 1200}
                    rows(conn, "difficulty_draws", draw | machine("classifier"))
                    rows(
                        conn,
                        "difficulty_rating_draws",
                        {"rating_id": f"{id}-dr{k}", "position": 0, "draw_id": draw["id"]},
                    )


def from_views(
    database,
) -> tuple[dict[str, dict], dict[str, dict], dict[tuple[str, str], Any]]:
    refreshed(database)
    with database.connect() as conn:
        served = {row["id"]: dict(row) for row in conn.execute(select(served_problems)).mappings()}
        retired = {
            row["id"]: dict(row) for row in conn.execute(select(retired_problems)).mappings()
        }
        placed = {
            (row.template_id, row.problem_id): row.matched_at
            for row in conn.execute(select(template_problems))
        }
        by_code = {tuple(row) for row in conn.execute(select(served_problem_codes))}
    # the codes view is `served_problems` unnested, each row its problem's label
    assert by_code == {
        (code, id, row["difficulty"], row["score"])
        for id, row in served.items()
        for code in row["codes"]
    }
    return served, retired, placed


@pytest.mark.parametrize("seed", range(3))
def test_the_views_fold_the_corpus_as_the_python_folds_do(database, seed):
    """Each view is the fold `load_problems`, `standing_ratings` and
    `standing_matches` make, on a corpus where every writer ties."""
    a_corpus(database, Random(seed))
    served, retired, placed = from_views(database)

    solutions = SolutionLog(database).heads()
    problems = load_problems(database, solutions)
    stands = standing_ratings(RatingLog(database).ratings())
    corpus = Corpus(problems, solutions, MatchLog(database).matched_verdicts())
    expected = {
        (template_id, problem_id)
        for template_id, found in corpus.covered.items()
        for problem_id in found
    }

    assert set(served) == {one.id for one in problems if one.served}
    assert set(retired) == {one.id for one in problems if not one.served}
    for one in problems:
        if one.served:
            continue
        row = retired[one.id]
        assert sorted(with_ancestors(row["codes"])) == one.techniques
        assert row["score"] == (stands[one.id].score if one.id in stands else None)
        assert row["deviation"] == (stands[one.id].deviation if one.id in stands else None)
    for one in problems:
        if not one.served:
            continue
        row = served[one.id]
        assert sorted(with_ancestors(row["codes"])) == one.techniques
        assert row["score"] == (stands[one.id].score if one.id in stands else None)
        assert row["deviation"] == (stands[one.id].deviation if one.id in stands else None)
        label = band(row["score"]) if row["score"] is not None else row["difficulty"]
        assert ProblemDifficulty(label) == one.difficulty
        assert (row["target_template_id"], row["target_technique"]) == (
            one.target_template_id,
            one.target_technique,
        )
    assert placed == {key: corpus.placed[key] for key in expected}
    assert expected


def test_a_landing_a_retirement_a_claim_and_a_rating_each_reach_the_next_read(database):
    """Each write moves the corpus version, so the next read refreshes the
    view it changed."""
    cards = seeded(database, card("c-a", templates=[template("form-a")]))
    form = cards[0].templates[0].id
    with database.begin() as conn:
        rows(conn, "problems", problem("p1"))
        rows(conn, "solutions", solution("p1-c0", "p1"))
        rows(conn, "template_matches", match("m1", form, "p1-c0", "generator", T0, True))
    served, _, placed = from_views(database)
    assert (set(served), set(placed)) == ({"p1"}, {(form, "p1")})

    with database.begin() as conn:
        rows(conn, "solution_claims", claim("sc1", "p1-c0", "user", T0, [CODES[1]]))
    served, _, _ = from_views(database)
    assert served["p1"]["codes"] == [CODES[1]]

    with database.begin() as conn:
        rows(conn, "difficulty_ratings", rating("dr1", "p1", "user", T0, 2000.0))
    served, _, _ = from_views(database)
    assert served["p1"]["score"] == 2000.0

    with database.begin() as conn:
        rows(conn, "problems", problem("p2"))
    served, _, _ = from_views(database)
    assert set(served) == {"p1", "p2"}

    problems = metadata.tables["problems"]
    with database.begin() as conn:
        retire = update(problems).where(problems.c.id == "p1")
        conn.execute(retire.values(status="retired", retired_reason="defective"))
    served, retired, placed = from_views(database)
    assert (set(served), set(retired), placed) == ({"p2"}, {"p1"}, {})


def test_a_read_with_the_version_unmoved_refreshes_nothing(database):
    """The views are rebuilt once per corpus change, not once per request."""
    with database.begin() as conn:
        rows(conn, "problems", problem("p1"))
    refreshed(database)
    sent: list[str] = []
    listen = lambda _c, _r, statement, *_: sent.append(statement)  # noqa: E731
    event.listen(database.engine, "after_cursor_execute", listen)
    try:
        refreshed(database)
    finally:
        event.remove(database.engine, "after_cursor_execute", listen)

    assert [one for one in sent if "REFRESH" in one] == []

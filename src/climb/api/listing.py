"""The problems listing, one page at a time: `api/problems.md`, The listing."""

from collections import defaultdict
from datetime import datetime
from math import ceil
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel

from climb.api.context import Root, UserId
from climb.board import problem_row
from climb.board.candidates import stalest
from climb.log import AttemptLog
from climb.problems.listing import (
    PER_PAGE,
    ProblemProgress,
    Wanted,
    counted,
    tried_shown,
    untried_page,
)
from climb.schema import Attempt, ProblemDifficulty
from climb.solution_claims import named_heads

router = APIRouter()


class Listed(BaseModel):
    """One problem on the listing. It carries the problem's techniques, which
    the page filters by, and no statement."""

    problem_id: str
    title: str
    difficulty: ProblemDifficulty | None
    techniques: list[str]
    attempt_count: int
    solved_count: int
    last_attempt_at: datetime | None


class Chip(BaseModel):
    """One filter's press, counting what pressing it would leave:
    `web-app/pages/problems/listing/`."""

    name: str
    count: int
    on: bool


class Listing(BaseModel):
    rows: list[Listed]
    difficulties: list[Chip]  # in the order a solver reads them
    # every technique a served problem carries, the most carried first, so no
    # chip moves as a count does
    tags: list[Chip]
    shown: int
    page: int
    pages: int
    progress: ProblemProgress


@router.get("/problems")
def listing(
    root: Root,
    user_id: UserId,
    technique: Annotated[list[str], Query()] = [],  # noqa: B006
    difficulty: Annotated[list[str], Query()] = [],  # noqa: B006
    page: int = 1,
) -> Listing:
    wanted = Wanted(tuple(technique), tuple(difficulty))
    attempts = AttemptLog(root).attempts(user_id)
    by_problem: dict[str, list[Attempt]] = defaultdict(list)
    for attempt in attempts:
        by_problem[attempt.problem_id].append(attempt)
    solved = {attempt.problem_id for attempt in attempts if attempt.solved_unaided}
    found = counted(root, wanted, by_problem, solved)
    pages = max(1, ceil(found.shown / PER_PAGE))
    page = min(max(1, page), pages)
    start, stop = (page - 1) * PER_PAGE, page * PER_PAGE

    # every problem never attempted sorts ahead of every attempted one
    tried = named_heads(root, tried_shown(root, wanted, by_problem))[0]
    untried = found.shown - len(tried)
    ids = untried_page(root, wanted, by_problem, start, min(stop, untried) - start)
    heads = {one.id: one for one in [*named_heads(root, ids)[0], *tried]}
    ids += [one.id for one in stalest(tried, attempts)][max(0, start - untried) : stop - untried]

    rows = [problem_row(heads[one], by_problem[one]) for one in ids]
    return Listing(
        rows=[
            Listed(
                problem_id=row.problem.id,
                title=row.problem.title,
                difficulty=row.problem.difficulty,
                techniques=row.problem.techniques,
                attempt_count=row.attempt_count,
                solved_count=row.solved_count,
                last_attempt_at=row.last_attempt_at,
            )
            for row in rows
        ],
        difficulties=[
            Chip(name=one, count=found.difficulties.get(one, 0), on=one in difficulty)
            for one in ProblemDifficulty
        ],
        tags=[
            Chip(name=name, count=count, on=name in technique)
            for name, _, count in sorted(found.tags, key=lambda one: (-one[1], one[0]))
        ],
        shown=found.shown,
        page=page,
        pages=pages,
        progress=found.progress,
    )

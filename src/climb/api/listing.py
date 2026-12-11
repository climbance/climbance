"""The problems listing, one page at a time: `api/problems.md`, The listing."""

from collections import defaultdict
from datetime import datetime
from math import ceil
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel

from climb.api.context import Root, UserId
from climb.board import problem_row
from climb.log import AttemptLog
from climb.problems.listing import (
    PER_PAGE,
    Record,
    Status,
    Wanted,
    counted,
    page_ids,
    random_pick,
)
from climb.schema import Attempt, ProblemDifficulty
from climb.solution_claims import named_heads
from climb.techniques import display_name

router = APIRouter()


class Listed(BaseModel):
    """One problem on the listing. It carries the problem's techniques, which
    the page filters by, and no statement."""

    problem_id: str
    slug: str
    title: str
    difficulty: ProblemDifficulty | None
    techniques: list[str]
    attempt_count: int
    solved_count: int
    last_attempt_at: datetime | None


class Chip(BaseModel):
    """One filter's press, counting what pressing it would leave:
    `web-app/pages/problems/listing/`. `label` is a technique's display name,
    and the name itself for the other filters. `total` ignores every filter."""

    name: str
    label: str
    count: int
    total: int
    on: bool


class Listing(BaseModel):
    rows: list[Listed]
    difficulties: list[Chip]  # in the order a solver reads them
    # every technique a served problem carries, the most carried first, so no
    # chip moves as a count does
    tags: list[Chip]
    statuses: list[Chip]  # not started, attempted, solved
    shown: int
    # the problems a random pick draws from: solved ones only where asked for
    pickable: int
    page: int
    pages: int


class RandomProblem(BaseModel):
    problem_id: str | None
    slug: str | None


Techniques = Annotated[list[str], Query(alias="technique")]
Difficulties = Annotated[list[str], Query(alias="difficulty")]
Statuses = Annotated[list[Status], Query(alias="status")]


def _record(attempts: list[Attempt]) -> tuple[Record, dict[str, list[Attempt]]]:
    by_problem: dict[str, list[Attempt]] = defaultdict(list)
    for attempt in attempts:
        by_problem[attempt.problem_id].append(attempt)
    return Record(
        status={
            one: Status.SOLVED if any(a.solved_unaided for a in tried) else Status.ATTEMPTED
            for one, tried in by_problem.items()
        },
        latest={one: max(a.finished_at for a in tried) for one, tried in by_problem.items()},
    ), by_problem


@router.get("/problems")
def listing(
    root: Root,
    user_id: UserId,
    technique: Techniques = [],  # noqa: B006
    difficulty: Difficulties = [],  # noqa: B006
    status: Statuses = [],  # noqa: B006
    q: str = "",
    page: int = 1,
) -> Listing:
    wanted = Wanted(tuple(technique), tuple(difficulty), tuple(status), q)
    record, by_problem = _record(AttemptLog(root).attempts(user_id))
    found = counted(root, wanted, record)
    pages = max(1, ceil(found.shown / PER_PAGE))
    page = min(max(1, page), pages)
    ids = page_ids(root, wanted, record, (page - 1) * PER_PAGE, PER_PAGE)
    heads = {one.id: one for one in named_heads(root, ids)[0]}
    rows = [problem_row(heads[one], by_problem[one]) for one in ids]
    by_status = {one: found.statuses.get(one, 0) for one in Status}
    unsolved = by_status[Status.NOT_STARTED] + by_status[Status.ATTEMPTED]
    pickable = found.shown if status else unsolved
    return Listing(
        rows=[
            Listed(
                problem_id=row.problem.id,
                slug=row.problem.slug,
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
            Chip(
                name=one,
                label=one,
                count=found.difficulties.get(one, 0),
                total=found.difficulty_totals.get(one, 0),
                on=one in difficulty,
            )
            for one in ProblemDifficulty
        ],
        tags=[
            Chip(
                name=name, label=display_name(name), count=count, total=total, on=name in technique
            )
            for name, total, count in sorted(found.tags, key=lambda one: (-one[1], one[0]))
        ],
        statuses=[
            Chip(
                name=one,
                label=one,
                count=count,
                total=found.status_totals.get(one, 0),
                on=one in status,
            )
            for one, count in by_status.items()
        ],
        shown=found.shown,
        pickable=pickable,
        page=page,
        pages=pages,
    )


@router.get("/random-problem")
def random_problem(
    root: Root,
    user_id: UserId,
    technique: Techniques = [],  # noqa: B006
    difficulty: Difficulties = [],  # noqa: B006
    status: Statuses = [],  # noqa: B006
    q: str = "",
) -> RandomProblem:
    """One problem from the listing's filtered set, as Open a random problem
    opens it."""
    wanted = Wanted(tuple(technique), tuple(difficulty), tuple(status), q)
    record, _ = _record(AttemptLog(root).attempts(user_id))
    picked = random_pick(root, wanted, record)
    if picked is None:
        return RandomProblem(problem_id=None, slug=None)
    return RandomProblem(problem_id=picked[0], slug=picked[1])

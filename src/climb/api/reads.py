"""The routes the drill loop reads: the board, a technique's candidates, one
picked problem, and a sitting's statement. `card_reads.py` reads the cards."""

from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from climb.api.card_reads import ListedCard, card_rows, listed_cards
from climb.api.context import Root, UserId
from climb.api.picks import (
    BoardPick,
    Gathered,
    board_offer,
    board_pick,
    gathered,
)
from climb.board import (
    TechniqueRow,
    candidates,
    excluded,
    per_technique,
    problem_row,
    stalest_first,
    ungrouped,
)
from climb.board.ability import ability
from climb.board.candidates import NEVER
from climb.board.judged import judgement_rates
from climb.cards import CardStore
from climb.cases import CaseLog
from climb.judgements import ItemStore
from climb.ladder import (
    unmet,
)
from climb.log import (
    AttemptLog,
    JudgementLog,
    SittingStore,
    acted_beyond_attempts,
)
from climb.pick import CardReading, listed
from climb.problems import ProblemStore
from climb.problems.views import served_codes
from climb.schema import (
    ProblemDifficulty,
)
from climb.sitting import Seated, get
from climb.solution_claims import load_problem, load_problems
from climb.storage import Database
from climb.submission import last_submitted, samples
from climb.techniques import with_ancestors

router = APIRouter()


class Board(BaseModel):
    """The board page's one read: the technique rows, the cards list and the
    pick, gathered once, `api/README.md`."""

    rows: list[TechniqueRow]
    ungrouped: int
    excluded: int
    # whether Overview should offer a returning learner the next pick
    acted: bool
    # the cards the board shows: `web-app/pages/practice/board/`
    in_progress: list[ListedCard]
    next: list[ListedCard]
    more: int  # the unlocked cards not yet started past `next`
    pick: BoardPick | None
    offers: list[BoardPick] = []  # the offers under the pick: `api/pick.md`
    # every card as the cards list reads it, so Overview needs no second read
    cards: list[ListedCard] = []


class Candidate(BaseModel):
    """A problem offered for a drill. The statement is left out: the clock
    starts when it is served."""

    problem_id: str
    title: str
    difficulty: ProblemDifficulty | None
    techniques: list[str]  # one problem reads as one row wherever it is listed
    attempt_count: int
    solved_count: int
    last_attempt_at: datetime | None


class Picked(BaseModel):
    """The problem a user picked, before its statement is served. The statement
    is left out, as a candidate's is."""

    problem_id: str
    title: str
    difficulty: ProblemDifficulty | None
    techniques: list[str]
    attempt_count: int
    solved_count: int
    last_attempt_at: datetime | None
    retired: bool = False  # the listing names no retired problem, and its URL answers


@router.get("/board")
def board(root: Root, user_id: UserId) -> Board:
    found = gathered(root, user_id, picking=True)
    pick = board_pick(found)
    opened = _opened(found, pick.card_slug if pick else None)
    attempts = found.attempts
    rows = per_technique(attempts, found.problems, found.claims)
    judgements = JudgementLog(root).for_user(user_id)
    # the items the user answered and their cards, read by id
    items = ItemStore(root).named({one.item_id for one in judgements}) if judgements else []
    cards = CardStore(root).holding({one.template_id for one in items}) if items else []
    rates = judgement_rates(judgements, items, cards)
    return Board(
        acted=bool(attempts or judgements) or acted_beyond_attempts(root, user_id),
        rows=[
            row.model_copy(
                update={
                    "judged": rates.get(row.technique),
                    "ability": ability(found.abilities, row.technique),
                }
            )
            for row in stalest_first(rows, with_ancestors(served_codes(root)))
        ],
        ungrouped=len(ungrouped(attempts, found.problems, found.claims)),
        excluded=len(excluded(attempts, found.problems)),
        in_progress=_in_progress(found),
        next=card_rows(found, opened[:NEXT_CARDS]),
        more=max(0, len(opened) - NEXT_CARDS),
        pick=pick,
        offers=[board_offer(found, one) for one in listed(found.offers)],
        cards=listed_cards(found),
    )


NEXT_CARDS = 5


def _in_progress(found: Gathered) -> list[ListedCard]:
    """The cards in progress, the most recently active first."""
    started = card_rows(found, [one for one in found.readings if one.run])
    return sorted(
        (one for one in started if one.in_progress),
        key=lambda one: one.status.last_at or NEVER,
        reverse=True,
    )


def _opened(found: Gathered, picked: str | None) -> list[CardReading]:
    """The unlocked cards not yet started, by depth, without the pick's card,
    which the pick's row already names."""
    return sorted(
        (
            one
            for one in found.readings
            if not one.run and one.card.slug != picked and not unmet(one.card, found.reached)
        ),
        key=lambda one: (one.depth, one.card.slug),
    )


@router.get("/techniques/{technique}/candidates")
def offered(root: Root, user_id: UserId, technique: str) -> list[Candidate]:
    rows = candidates(technique, load_problems(root), AttemptLog(root).attempts(user_id))
    return [
        Candidate(
            problem_id=row.problem.id,
            title=row.problem.title,
            difficulty=row.problem.difficulty,
            techniques=row.problem.techniques,
            attempt_count=row.attempt_count,
            solved_count=row.solved_count,
            last_attempt_at=row.last_attempt_at,
        )
        for row in rows
    ]


# by id alone: a rung of a card's ladder reaches the same problem, and no path
# under a technique names that
@router.get("/problems/{problem_id}")
def picked(root: Root, user_id: UserId, problem_id: str) -> Picked:
    problem = load_problem(root, problem_id)
    if problem is None:
        raise HTTPException(status_code=404, detail=f"no problem {problem_id}")
    attempts = [
        attempt
        for attempt in AttemptLog(root).attempts(user_id)
        if attempt.problem_id == problem_id
    ]
    row = problem_row(problem, attempts)
    return Picked(
        problem_id=problem.id,
        title=problem.title,
        difficulty=problem.difficulty,
        techniques=problem.techniques,
        attempt_count=row.attempt_count,
        solved_count=row.solved_count,
        last_attempt_at=row.last_attempt_at,
        retired=not problem.served,
    )


@router.get("/sittings/{sitting_id}")
def sitting(root: Root, user_id: UserId, sitting_id: str) -> Seated:
    seated = get(ProblemStore(root), SittingStore(root), sitting_id, user_id=user_id)
    return _read_back(root, seated, seated.sitting.problem_id)


def _read_back(root: Database, read: Seated, problem_id: str) -> Seated:
    cases = CaseLog(root)
    last = last_submitted(AttemptLog(root), cases, read.sitting)
    return read.model_copy(
        update={
            "last": last,
            "samples": samples(cases, problem_id),
            "cases": cases.count(problem_id),
        }
    )

"""The routes the drill loop reads: the board, the cards, one card as its page
studies it, a technique's candidates, one picked problem, and a sitting's
statement."""

from datetime import datetime
from enum import StrEnum

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from climb.api.context import Root, UserId
from climb.api.picks import ladders_corpus, logged_problems, started_ladders, user_slips
from climb.attempt_claims import standing_attempt_claims
from climb.board import (
    TechniqueRow,
    candidates,
    every,
    excluded,
    per_technique,
    problem_row,
    stalest_first,
    ungrouped,
)
from climb.board.judged import judgement_rates
from climb.cards import CardStore
from climb.cards.graph import depths
from climb.cases import CaseLog
from climb.graduation import Next, Slip, reading
from climb.judgements import ItemStore
from climb.ladder import (
    CardState,
    Gap,
    Ladder,
    Rung,
    locked_by,
    met,
    required_by,
    unmet,
)
from climb.log import (
    AttemptLog,
    CardRunLog,
    JudgementLog,
    RecallLog,
    SittingStore,
    acted_beyond_attempts,
    latest_by_attempt,
    latest_recalls,
)
from climb.problems import ProblemStore
from climb.problems.views import served_codes
from climb.schema import (
    Attempt,
    Card,
    CardRun,
    Hint,
    Problem,
    ProblemDifficulty,
    RecallAttempt,
    Template,
)
from climb.sitting import Carry, Seated, Served, carry, get, last_submitted, serve
from climb.solution_claims import load_problem, load_problems, named_problems
from climb.storage import Database
from climb.techniques import family, with_ancestors

router = APIRouter()


class Board(BaseModel):
    rows: list[TechniqueRow]
    ungrouped: int
    excluded: int
    # an engine act, before the device's: `web-app/pages/practice/board/`
    acted: bool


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


class Listed(BaseModel):
    """One problem on the listing of every served problem. It carries the
    problem's techniques, which the page filters by, and no statement."""

    problem_id: str
    title: str
    difficulty: ProblemDifficulty | None
    techniques: list[str]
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


class Recalled(BaseModel):
    """One template's recall state: the last reproduction of it, and nothing
    of the ones before, which stay in the log."""

    template_id: str
    last_at: datetime | None  # absent where the form was never recalled
    hints: list[Hint]
    verified: bool


class Probed(BaseModel):
    """One probe the start drew, named as the page shows it."""

    problem: Problem
    assigned_at: datetime
    attempted: bool


class Waiting(BaseModel):
    """A required card a locked card waits on, named as its page names it."""

    slug: str
    title: str


class Studied(BaseModel):
    """A card as its page reads it. The ladder, the progress and the recall
    state are folds, and `content-repo/cards.md` gives why none is stored."""

    card: Card
    run: CardRun | None  # absent until the card is started
    rungs: list[Rung]
    gaps: list[Gap]
    recall: list[Recalled]
    probes: list[Probed]
    # the required cards not yet met; a run starts once none is left
    waiting: list[Waiting]


@router.get("/board")
def board(root: Root, user_id: UserId) -> Board:
    log = AttemptLog(root)
    attempts = log.attempts(user_id)
    named = named_problems(root, {attempt.problem_id for attempt in attempts})
    problems = {problem.id: problem for problem in named}
    claims = standing_attempt_claims(log.claims(user_id))
    rows = per_technique(attempts, problems, claims, latest_by_attempt(log.self_labels(user_id)))
    judgements = JudgementLog(root).for_user(user_id)
    # the items the user answered and their cards, read by id
    items = ItemStore(root).named({one.item_id for one in judgements}) if judgements else []
    cards = CardStore(root).holding({one.template_id for one in items}) if items else []
    rates = judgement_rates(judgements, items, cards)
    return Board(
        acted=bool(attempts or judgements) or acted_beyond_attempts(root, user_id),
        rows=[
            row.model_copy(update={"judged": rates.get(row.technique)})
            for row in stalest_first(rows, with_ancestors(served_codes(root)))
        ],
        ungrouped=len(ungrouped(attempts, problems, claims)),
        excluded=len(excluded(attempts, problems)),
    )


class Progress(BaseModel):
    """A started card's ladder, counted as its row reads it."""

    rungs: int
    solved: int  # since the run began, as the card's page counts a rung
    required: int
    required_solved: int
    gaps: int


class CardStatus(BaseModel):
    """Where the user stands on a card, as the cards list reads it. Folded on
    every read, as the card's own page folds it."""

    started_at: datetime | None  # absent until the card is started
    state: CardState
    # the spaced check a template waits for, or a graduated card's due recall
    next: Next | None
    # absent until the card is started: an unstarted card's ladder is never
    # built, since its row shows nothing of it
    ladder: Progress | None
    # a mark per template, in the card's order, once one form was recalled:
    # `web-app/pages/cards/cards/cards.md`
    recall: list[RecallMark]
    # the latest of the run's start, a recall, and an attempt on a rung since
    # the run began
    last_at: datetime | None


class RecallReading(StrEnum):
    READ = "read"  # the template carries no case, so it is read and never recalled
    NEVER = "never"
    FAILED = "failed"
    HINTED = "hinted"  # passed with hints
    CLEAN = "clean"


class RecallMark(BaseModel):
    """One template's last recall, as the cards list marks it."""

    title: str
    reading: RecallReading


class ListedCard(BaseModel):
    """A card as its row on the cards list reads: no brief and no form, which
    its own page shows."""

    id: str
    slug: str
    technique: str
    module: str
    title: str
    trigger: str
    requires: list[str]  # the slugs of the cards it requires
    family: str  # the technique the cards list groups this card under
    status: CardStatus
    depth: int  # the longest chain of requirements below it: `content-repo/card-graph.md`
    met: bool  # the cards requiring it may start: `api/card-states.md`
    waiting: list[Waiting]  # the required cards not yet met


@router.get("/cards")
def every_card(root: Root, user_id: UserId) -> list[ListedCard]:
    attempts = AttemptLog(root).attempts(user_id)
    runs = CardRunLog(root).opened(user_id)
    recalls = RecallLog(root).by_card(user_id)
    sittings = SittingStore(root).all(user_id)
    cards = CardStore(root).headed()
    problems = logged_problems(root, attempts, sittings, runs.values())
    by_id = {problem.id: problem for problem in problems}
    slipped = user_slips(root, user_id, by_id, attempts, cards)
    _, held = started_ladders(root, cards, runs, attempts, sittings, problems)
    reached = {
        card.slug
        for card in cards
        if card.slug in held and met(runs[card.id], held[card.slug].rungs, attempts)
    }
    deep = depths(cards)
    titles = {card.slug: card.title for card in cards}
    listed = [
        ListedCard(
            id=card.id,
            slug=card.slug,
            technique=card.technique,
            module=card.module,
            title=card.title,
            trigger=card.trigger,
            requires=sorted({one.card for one in card.requires}),
            family=family(card.technique),
            status=_status(
                card,
                runs.get(card.id),
                held.get(card.slug),
                attempts,
                by_id,
                recalls.get(card.id, []),
                slipped,
            ),
            depth=deep[card.slug],
            met=card.slug in reached,
            waiting=[Waiting(slug=one, title=titles[one]) for one in unmet(card, reached)],
        )
        for card in cards
    ]
    # the card graph's order, by depth: `web-app/pages/cards/cards/`
    return sorted(listed, key=lambda one: (one.depth, one.slug))


# by slug: a re-seed keeps the slug and the URL a page links to, where the id
# is minted per store
@router.get("/cards/{slug}")
def card(root: Root, user_id: UserId, slug: str) -> Studied:
    found = _card(root, slug)
    runs = CardRunLog(root)
    run = runs.started(user_id, found.id)
    attempts = AttemptLog(root).attempts(user_id)
    sittings = SittingStore(root).all(user_id)
    cards = CardStore(root).all()
    # the card and the cards it requires, whose ladders the lock reads
    read = [found, *required_by(found, cards)]
    problems = logged_problems(root, attempts, sittings, [run] if run else [])
    corpus = ladders_corpus(root, read, attempts, sittings, problems)
    resolved = corpus.ladder(
        found, attempts, since=run.started_at if run else None, sittings=sittings
    )
    # a started card stays open, so only a card not yet started reads the lock
    waiting = [] if run else locked_by(found, cards, runs, corpus, attempts, user_id=user_id)
    return Studied(
        card=found,
        run=run,
        rungs=resolved.rungs,
        gaps=resolved.gaps,
        recall=_recall(found, RecallLog(root).for_card(user_id, found.id)),
        probes=_probes(run, problems, attempts),
        waiting=[Waiting(slug=one.slug, title=one.title) for one in waiting],
    )


def _status(
    card: Card,
    run: CardRun | None,
    resolved: Ladder | None,
    attempts: list[Attempt],
    problems: dict[str, Problem],
    recalls: list[RecallAttempt],
    slipped: frozenset[Slip],
) -> CardStatus:
    rungs = resolved.rungs if resolved else []
    state, upcoming = reading(card, run, rungs, attempts, problems, recalls, slipped)
    since = run.started_at if run else None
    recall = _recall(card, recalls)
    taught = {rung.problem.id for rung in rungs}
    touched = [
        *([since] if since else []),
        *(one.last_at for one in recall if one.last_at),
        *(
            one.finished_at
            for one in attempts
            if since and one.problem_id in taught and one.finished_at >= since
        ),
    ]
    return CardStatus(
        started_at=since,
        state=state,
        next=upcoming,
        ladder=Progress(
            rungs=len(rungs),
            solved=sum(rung.solved for rung in rungs),
            required=sum(rung.required for rung in rungs),
            required_solved=sum(rung.required and rung.solved for rung in rungs),
            gaps=len(resolved.gaps),
        )
        if resolved
        else None,
        recall=_marks(card, recall),
        last_at=max(touched, default=None),
    )


def _marks(card: Card, recalled: list[Recalled]) -> list[RecallMark]:
    if not any(one.last_at for one in recalled):
        return []
    return [
        RecallMark(title=template.title, reading=_reading(template, one))
        for template, one in zip(card.templates, recalled, strict=True)
    ]


def _reading(template: Template, recalled: Recalled) -> RecallReading:
    if not template.recallable:
        return RecallReading.READ
    if recalled.last_at is None:
        return RecallReading.NEVER
    if not recalled.verified:
        return RecallReading.FAILED
    return RecallReading.HINTED if recalled.hints else RecallReading.CLEAN


def _probes(run: CardRun | None, problems: list[Problem], attempts: list[Attempt]) -> list[Probed]:
    # the problem rather than its id, since the page names what it offers
    if run is None:
        return []
    by_id = {problem.id: problem for problem in problems}
    tried = {attempt.problem_id for attempt in attempts}
    return [
        Probed(
            problem=by_id[one.problem_id],
            assigned_at=one.assigned_at,
            attempted=one.problem_id in tried,
        )
        for one in run.probes
        if one.problem_id in by_id
    ]


def _recall(card: Card, attempts: list[RecallAttempt]) -> list[Recalled]:
    # a row per template, in the order the card authored them, so a form never
    # recalled reads beside the ones that were
    latest = latest_recalls(attempts)
    return [
        Recalled(
            template_id=template.id,
            last_at=one.created_at if one else None,
            hints=one.hints if one else [],
            verified=bool(one and one.verified),
        )
        for template in card.templates
        for one in [latest.get(template.id)]
    ]


def _card(root: Database, slug: str) -> Card:
    found = CardStore(root).by_slug(slug)
    if found is None:
        raise HTTPException(status_code=404, detail=f"no card {slug}")
    return found


@router.get("/techniques/{technique}/cards")
def cards(root: Root, technique: str) -> list[Card]:
    taught = [
        card for card in CardStore(root).all() if technique in with_ancestors([card.technique])
    ]
    return sorted(taught, key=lambda one: one.slug)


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


# every served problem at once, where the candidates are one technique's. The
# page filters by the techniques a problem carries, so the route sends them
@router.get("/problems")
def every_problem(root: Root, user_id: UserId) -> list[Listed]:
    rows = every(load_problems(root), AttemptLog(root).attempts(user_id))
    return [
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


# mints nothing: a reading touches the sitting running on the problem, and a
# clock press or a submission mints one
@router.get("/problems/{problem_id}/statement")
def statement(root: Root, user_id: UserId, problem_id: str) -> Served:
    served = serve(ProblemStore(root), SittingStore(root), problem_id, user_id=user_id)
    if served.sitting is None:
        return served
    return served.model_copy(
        update={"last": last_submitted(AttemptLog(root), CaseLog(root), served.sitting)}
    )


@router.get("/sittings/{sitting_id}")
def sitting(root: Root, user_id: UserId, sitting_id: str) -> Seated:
    seated = get(ProblemStore(root), SittingStore(root), sitting_id, user_id=user_id)
    return seated.model_copy(
        update={"last": last_submitted(AttemptLog(root), CaseLog(root), seated.sitting)}
    )


# `card` names the card the problem was opened from: its open run bounds what
# is carried
@router.get("/problems/{problem_id}/carry")
def carried(root: Root, user_id: UserId, problem_id: str, card: str | None = None) -> Carry:
    attempts = [one for one in AttemptLog(root).attempts(user_id) if one.problem_id == problem_id]
    run = CardRunLog(root).started(user_id, _card(root, card).id) if card else None
    return carry(attempts, run_started_at=run.started_at if run else None)

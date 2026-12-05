"""The routes the drill loop reads: the board, the cards, one card as its page
studies it, a technique's candidates, one picked problem, and a sitting's
statement."""

from datetime import datetime
from enum import StrEnum

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from climb.api.context import Root, UserId
from climb.api.picks import (
    BoardPick,
    Gathered,
    board_pick,
    gathered,
    ladders_corpus,
    logged_problems,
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
from climb.board.candidates import NEVER
from climb.board.judged import judgement_rates
from climb.cards import CardStore
from climb.cards.catalogue import CardTopic, catalogue_topic
from climb.cases import CaseLog
from climb.graduation import Next
from climb.judgements import ItemStore
from climb.ladder import (
    CardState,
    Gap,
    Ladder,
    Rung,
    locked_by,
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
    latest_recalls,
)
from climb.pick import CardReading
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
from climb.sitting import Carry, Seated, Served, carry, get, serve
from climb.solution_claims import load_problem, load_problems, named_problems
from climb.storage import Database
from climb.submission import last_submitted, samples
from climb.techniques import family, with_ancestors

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
    found = gathered(root, user_id, picking=True)
    pick = board_pick(found)
    opened = _opened(found, pick.card_slug if pick else None)
    attempts = found.attempts
    rows = per_technique(attempts, found.problems, found.claims, found.labels)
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
        ungrouped=len(ungrouped(attempts, found.problems, found.claims)),
        excluded=len(excluded(attempts, found.problems)),
        in_progress=_in_progress(found),
        next=_listed(found, opened[:NEXT_CARDS]),
        more=max(0, len(opened) - NEXT_CARDS),
        pick=pick,
    )


STUDYING = (CardState.ACQUIRING, CardState.CONSOLIDATING)
NEXT_CARDS = 5


def _in_progress(found: Gathered) -> list[ListedCard]:
    """The cards acquiring or consolidating, the most recently active first."""
    started = _listed(found, [one for one in found.readings if one.run])
    return sorted(
        (one for one in started if one.status.state in STUDYING),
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
    # `web-app/pages/cards/cards/README.md`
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

    slug: str
    technique: str
    module: str
    title: str
    description: str | None = None
    trigger: str
    requires: list[str]  # the slugs of the cards it requires
    family: str  # the technique the cards list groups this card under
    topic_id: CardTopic = CardTopic.OTHER
    suggestion_rank: int | None = Field(default=None, ge=1, le=4)
    status: CardStatus
    depth: int  # the longest chain of requirements below it: `content-repo/card-graph.md`
    met: bool  # its dependents can be suggested: `api/card-states.md`
    waiting: list[Waiting]  # the required cards not yet met


@router.get("/cards")
def every_card(root: Root, user_id: UserId) -> list[ListedCard]:
    found = gathered(root, user_id, picking=False)
    cards = _listed(found, found.readings)
    for rank, card in enumerate(_suggested(cards), start=1):
        card.suggestion_rank = rank
    return cards


def _suggested(cards: list[ListedCard]) -> list[ListedCard]:
    """Suggest extensions before roots, using catalogue order to break ties."""
    eligible = [
        card for card in cards if card.status.state == CardState.NOT_STARTED and not card.waiting
    ]
    extensions = [card for card in eligible if card.requires]
    roots = [card for card in eligible if not card.requires]
    suggestions: list[ListedCard] = []
    topics: set[CardTopic] = set()
    for group in (extensions, roots):
        repeated: list[ListedCard] = []
        for card in group:
            if card.topic_id in topics:
                repeated.append(card)
            else:
                suggestions.append(card)
                topics.add(card.topic_id)
        suggestions.extend(repeated)
        if len(suggestions) >= 4:
            break
    return suggestions[:4]


def _listed(found: Gathered, readings: list[CardReading]) -> list[ListedCard]:
    titles = {card.slug: card.title for card in found.cards}
    listed: list[ListedCard] = []
    for one in readings:
        technique_family = family(one.card.technique)
        row = ListedCard(
            slug=one.card.slug,
            technique=one.card.technique,
            module=one.card.module,
            title=one.card.title,
            trigger=one.card.trigger,
            description=one.card.description,
            requires=sorted({edge.card for edge in one.card.requires}),
            family=technique_family,
            topic_id=catalogue_topic(one.card.slug, technique_family),
            status=_status(
                one,
                found.ladders.get(one.card.slug),
                found.attempts,
                found.recalls.get(one.card.id, []),
            ),
            depth=one.depth,
            met=one.card.slug in found.reached,
            waiting=[
                Waiting(slug=slug, title=titles[slug]) for slug in unmet(one.card, found.reached)
            ],
        )
        listed.append(row)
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
        # whole, since the page names what each probe offers
        probes=_probes(
            run,
            named_problems(root, {one.problem_id for one in run.probes} if run else set()),
            attempts,
        ),
        waiting=[Waiting(slug=one.slug, title=one.title) for one in waiting],
    )


def _status(
    read: CardReading,
    resolved: Ladder | None,
    attempts: list[Attempt],
    recalls: list[RecallAttempt],
) -> CardStatus:
    card, run, rungs = read.card, read.run, read.rungs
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
        state=read.state,
        next=read.next,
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
    by_id = {problem.id: problem for problem in problems if problem.served}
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
    return _read_back(root, served, problem_id)


@router.get("/sittings/{sitting_id}")
def sitting(root: Root, user_id: UserId, sitting_id: str) -> Seated:
    seated = get(ProblemStore(root), SittingStore(root), sitting_id, user_id=user_id)
    return _read_back(root, seated, seated.sitting.problem_id)


def _read_back[T: Served | Seated](root: Database, read: T, problem_id: str) -> T:
    cases = CaseLog(root)
    last = last_submitted(AttemptLog(root), cases, read.sitting) if read.sitting else None
    return read.model_copy(update={"last": last, "samples": samples(cases, problem_id)})


# `card` names the card the problem was opened from: its open run bounds what
# is carried
@router.get("/problems/{problem_id}/carry")
def carried(root: Root, user_id: UserId, problem_id: str, card: str | None = None) -> Carry:
    attempts = [one for one in AttemptLog(root).attempts(user_id) if one.problem_id == problem_id]
    run = CardRunLog(root).started(user_id, _card(root, card).id) if card else None
    return carry(attempts, run_started_at=run.started_at if run else None)

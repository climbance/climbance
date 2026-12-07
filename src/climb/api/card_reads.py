"""The routes reading the cards: every card as a row, one card as its page
studies it, and the cards teaching a technique."""

from datetime import datetime
from enum import StrEnum

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from climb.api.context import Root, UserId
from climb.api.picks import (
    BoardPick,
    Gathered,
    board_offer,
    gathered,
    ladders_corpus,
    logged_problems,
    user_slips,
)
from climb.board.ability import Ability, ability
from climb.cards import CardStore
from climb.cards.catalogue import CardTopic, catalogue_topic
from climb.cards.graph import depths
from climb.graduation import Next, Slip, fold
from climb.grouping import held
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
    RecallLog,
    TestRunLog,
    latest_recalls,
)
from climb.pick import CardReading, continues, in_progress, next_steps
from climb.schema import (
    Attempt,
    Card,
    CardRun,
    Hint,
    Problem,
    RecallAttempt,
    Template,
)
from climb.solution_claims import named_problems
from climb.storage import Database
from climb.techniques import family, with_ancestors

router = APIRouter()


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
    # solved unaided since the run began, as graduation counts a probe
    solved: bool = False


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
    status: CardStatus  # as the card's row carries it


class Progress(BaseModel):
    """A started card's ladder, counted as its row reads it."""

    rungs: int
    solved: int  # since the run began, as the card's page counts a rung
    required: int
    required_solved: int
    gaps: int


class Lapse(BaseModel):
    """A form missed since the card graduated, and when the review failed."""

    title: str
    at: datetime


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
    # what the card still waits for, which the card step is read from:
    # `api/card-states.md`
    checks: list[Next] = []
    probe_left: bool = False
    lapses: list[Lapse] = []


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
    # a card not started: how many rungs a start would draw, the same for
    # every user. A started card's own count is in its status's ladder
    rungs: int | None = None
    # the technique's, absent while it has no game: `api/mastery.md`
    ability: Ability | None = None
    depth: int  # the longest chain of requirements below it: `content-repo/card-graph.md`
    met: bool  # its dependents can be suggested: `api/card-states.md`
    in_progress: bool  # acquiring, consolidating or lapsed
    waiting: list[Waiting]  # the required cards not yet met
    # the card's first act in the pick's order, absent with nothing to do now:
    # `api/pick.md`. A new card's start is no step, since its row starts it
    next_step: BoardPick | None = None
    # that act's place among every offer, so Continue studying lists the cards
    # as the pick serves them
    next_step_order: int | None = None
    # in progress, or graduated with a review due: `api/pick.md`
    continue_studying: bool = False


@router.get("/cards")
def every_card(root: Root, user_id: UserId) -> list[ListedCard]:
    # picking: each row's next step is read from the pick's offers
    return listed_cards(gathered(root, user_id, picking=True))


def listed_cards(found: Gathered) -> list[ListedCard]:
    """Every card as its row reads, with the suggestions ranked."""
    cards = card_rows(found, found.readings)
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


def card_rows(found: Gathered, readings: list[CardReading]) -> list[ListedCard]:
    titles = {card.slug: card.title for card in found.cards}
    steps = next_steps(found.offers)
    listed: list[ListedCard] = []
    for one in readings:
        technique_family = family(one.card.technique)
        order, step = steps.get(one.card.slug, (None, None))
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
            rungs=None if one.run else found.sizes.get(one.card.slug),
            ability=ability(found.abilities, one.card.technique),
            depth=one.depth,
            met=one.card.slug in found.reached,
            in_progress=in_progress(one.state),
            next_step=board_offer(found, step) if step else None,
            next_step_order=order,
            continue_studying=continues(one.state, step),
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
    ran = TestRunLog(root).heads(user_id)
    sat = held(root, user_id, attempts, ran)
    cards = CardStore(root).all()
    # the card and the cards it requires, whose ladders the lock reads
    read = [found, *required_by(found, cards)]
    problems = logged_problems(root, attempts, sat, [run] if run else [])
    corpus = ladders_corpus(root, read, attempts, sat, problems)
    resolved = corpus.ladder(found, attempts, since=run.started_at if run else None, held=sat)
    # a started card stays open, so only a card not yet started reads the lock
    waiting = [] if run else locked_by(found, cards, runs, corpus, attempts, user_id=user_id)
    recalls = RecallLog(root).for_card(user_id, found.id)
    by_id = {one.id: one for one in problems}
    # a card not started reads no slip, since no state past its ladder is read
    slipped: frozenset[Slip] = frozenset()
    if run:
        slipped = user_slips(root, user_id, by_id, attempts, cards, ran=ran)
    state, waits, due = fold(found, run, resolved.rungs, attempts, by_id, recalls, slipped, ran=ran)
    folded = CardReading(
        card=found,
        depth=depths(cards)[found.slug],
        locked=bool(waiting),
        run=run,
        rungs=resolved.rungs,
        state=state,
        next=waits.checks[0] if waits.checks else due,
        waits=waits,
    )
    return Studied(
        card=found,
        run=run,
        rungs=resolved.rungs,
        gaps=resolved.gaps,
        recall=_recall(found, recalls),
        # whole, since the page names what each probe offers
        probes=_probes(
            run,
            named_problems(root, {one.problem_id for one in run.probes} if run else set()),
            attempts,
        ),
        waiting=[Waiting(slug=one.slug, title=one.title) for one in waiting],
        # no ladder on a card not started, as its row carries none
        status=_status(folded, resolved if run else None, attempts, recalls),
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
        checks=read.waits.checks,
        probe_left=read.waits.probe,
        lapses=[
            Lapse(title=template.title, at=read.waits.lapses[template.id])
            for template in card.templates
            if template.id in read.waits.lapses
        ],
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
    solved = {
        attempt.problem_id
        for attempt in attempts
        if attempt.solved_unaided and attempt.finished_at >= run.started_at
    }
    return [
        Probed(
            problem=by_id[one.problem_id],
            assigned_at=one.assigned_at,
            attempted=one.problem_id in tried,
            solved=one.problem_id in solved,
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

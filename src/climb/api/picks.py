"""The board's pick, gathered from the stores as the cards list is, and the
prediction stored as the user takes it: `api/predictions.md`."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from climb import template_schedule
from climb.api.context import Root, UserId
from climb.attempt_claims import standing_attempt_claims
from climb.board import execution as executed
from climb.cards import CardStore
from climb.cards.graph import depths
from climb.diagnosing import measured_causes
from climb.graduation import Slip, reading, slips
from climb.ids import new_id
from climb.knowledge.schedule import Review
from climb.ladder import Corpus, Ladder, met, unmet
from climb.ladder_rows import Wanted, bounded
from climb.log import (
    AttemptLog,
    CardRunLog,
    PredictionLog,
    RecallLog,
    SittingStore,
    latest_by_attempt,
)
from climb.pick import CardReading, Pick, pick
from climb.schema import (
    Act,
    Attempt,
    Card,
    CardRun,
    Prediction,
    Problem,
    ProblemHead,
    Rank,
    Sitting,
)
from climb.solution_claims import named_problems
from climb.template_schedule import recall_probability, reviews

router = APIRouter()


class BoardPick(BaseModel):
    """The pick, named as the board shows it."""

    rank: Rank
    act: Act
    probe: bool
    card_slug: str
    card_title: str
    technique: str  # the card's, which a sitting the pick opens is drilled for
    template_slug: str | None
    template_title: str | None
    problem_id: str | None
    problem_title: str | None


class Taken(BaseModel):
    """The pick the board showed, which the user took."""

    card_slug: str
    template_slug: str | None = None
    problem_id: str | None = None


@dataclass(frozen=True, slots=True)
class Gathered:
    chosen: Pick | None
    cards: list[Card]
    # the problems the user's log names, whole, and every head a ladder read
    problems: dict[str, Problem]
    heads: dict[str, ProblemHead]
    attempts: list[Attempt]
    runs: dict[str, CardRun]  # the open run per card id
    reviews: dict[str, list[Review]]
    execution: dict[str, tuple[int, float | None]]
    now: datetime


def user_slips(
    root: Root,
    user_id: str,
    problems: dict[str, Problem],
    attempts: list[Attempt],
    cards: list[Card] | None = None,
) -> frozenset[Slip]:
    """The user's failed sittings that held the form, read from the standing
    self-labels and the measured diagnoses."""
    log = AttemptLog(root)
    labels = {key: one.mode for key, one in latest_by_attempt(log.self_labels(user_id)).items()}
    held = CardStore(root).all() if cards is None else cards
    templates = {one.id: one for card in held for one in card.templates}
    diagnosed = measured_causes(problems, templates, attempts, log.diagnoses(user_id))
    return slips(attempts, problems, labels, diagnosed)


def logged_problems(
    root: Root, attempts: list[Attempt], sittings: list[Sitting], runs: Iterable[CardRun]
) -> list[Problem]:
    """The problems the user's attempts, sittings and runs' probes name, read
    whole by id."""
    named = {one.problem_id for one in attempts} | {one.problem_id for one in sittings}
    named |= {probe.problem_id for run in runs for probe in run.probes}
    return named_problems(root, named)


def ladders_corpus(
    root: Root,
    cards: list[Card],
    attempts: list[Attempt],
    sittings: list[Sitting],
    named: list[Problem],
    **wanted: bool,
) -> Corpus:
    """The corpus the cards' ladders read, bounded by them: `ladder_rows.py`."""
    return bounded(
        root,
        cards,
        Wanted(
            named=[ProblemHead.model_validate(one) for one in named],
            tried={one.problem_id for one in attempts},
            sat=len({one.problem_id for one in sittings}),
            **wanted,
        ),
    )


def started_ladders(
    root: Root,
    cards: list[Card],
    runs: dict[str, CardRun],
    attempts: list[Attempt],
    sittings: list[Sitting],
    named: list[Problem],
    **wanted: bool,
) -> tuple[Corpus, dict[str, Ladder]]:
    """The ladder of each card the user started, by slug, and the corpus they
    read. A card with no run is not started and not met whatever its ladder
    holds, so none is built for it."""
    started = [card for card in cards if card.id in runs]
    corpus = ladders_corpus(root, started, attempts, sittings, named, **wanted)
    return corpus, {
        card.slug: corpus.ladder(card, attempts, since=runs[card.id].started_at, sittings=sittings)
        for card in started
    }


def _gathered(root: Root, user_id: str) -> Gathered:
    log = AttemptLog(root)
    attempts = log.attempts(user_id)
    standing = latest_by_attempt(log.self_labels(user_id))
    cards = CardStore(root).headed()
    runs, recalls = CardRunLog(root).opened(user_id), RecallLog(root).all(user_id)
    sittings = SittingStore(root).all(user_id)
    problems = logged_problems(root, attempts, sittings, runs.values())
    by_id = {one.id: one for one in problems}
    slipped = user_slips(root, user_id, by_id, attempts, cards)
    read = executed.execution(
        attempts, by_id, standing_attempt_claims(log.claims(user_id)), standing
    )
    corpus, held = started_ladders(root, cards, runs, attempts, sittings, problems, written=True)
    reached = {
        card.slug
        for card in cards
        if card.slug in held and met(runs[card.id], held[card.slug].rungs, attempts)
    }
    deep = depths(cards)
    readings: list[CardReading] = []
    for card in cards:
        run = runs.get(card.id)
        rungs = held[card.slug].rungs if card.slug in held else []
        own = [one for one in recalls if one.card_id == card.id]
        state, upcoming = reading(card, run, rungs, attempts, by_id, own, slipped)
        readings.append(
            CardReading(
                card=card,
                depth=deep[card.slug],
                locked=run is None and bool(unmet(card, reached)),
                run=run,
                rungs=rungs,
                state=state,
                next=upcoming,
                execution=read.get(card.technique, (0, None))[1],
            )
        )
    found_reviews = reviews(recalls, attempts, by_id)
    now = datetime.now(UTC)
    heads = {one.id: one for one in corpus.problems}
    chosen = pick(readings, found_reviews, heads.values(), attempts, now)
    return Gathered(chosen, cards, by_id, heads, attempts, runs, found_reviews, read, now)


@router.get("/pick")
def board_pick(root: Root, user_id: UserId) -> BoardPick | None:
    found = _gathered(root, user_id)
    if found.chosen is None:
        return None
    card = next(one for one in found.cards if one.slug == found.chosen.card_slug)
    template = next((one for one in card.templates if one.id == found.chosen.template_id), None)
    problem = found.heads.get(found.chosen.problem_id) if found.chosen.problem_id else None
    return BoardPick(
        rank=found.chosen.rank,
        act=found.chosen.act,
        probe=found.chosen.probe,
        card_slug=card.slug,
        card_title=card.title,
        technique=card.technique,
        template_slug=template.slug if template else None,
        template_title=template.title if template else None,
        problem_id=problem.id if problem else None,
        problem_title=problem.title if problem else None,
    )


@router.post("/pick")
def taken(root: Root, user_id: UserId, body: Taken) -> Prediction:
    """Stores what the pick predicts as the user takes it, once per pick: a
    second take before any outcome returns the first prediction."""
    found = _gathered(root, user_id)
    chosen = found.chosen
    card = next((one for one in found.cards if chosen and one.slug == chosen.card_slug), None)
    template = (
        next((one for one in card.templates if chosen and one.id == chosen.template_id), None)
        if card
        else None
    )
    shown = (body.card_slug, body.template_slug, body.problem_id)
    current = (
        (card.slug, template.slug if template else None, chosen.problem_id)
        if card and chosen
        else None
    )
    # the board showed a pick that no longer stands, so its prediction would
    # be made about an act the schedule did not choose
    if chosen is None or card is None or current != shown:
        raise HTTPException(status_code=409, detail="the pick moved; reload the board")
    log = PredictionLog(root)
    pending = _pending(log.for_user(user_id), chosen, card, found)
    if pending is not None:
        return pending
    reviewed = found.reviews.get(chosen.template_id, []) if chosen.template_id else []
    prediction = Prediction(
        id=new_id(),
        created_at=found.now,
        user_id=user_id,
        rank=chosen.rank,
        act=chosen.act,
        card_id=card.id,
        template_id=chosen.template_id,
        problem_id=chosen.problem_id,
        probe=chosen.probe,
        recall_probability=recall_probability(reviewed, found.now) if reviewed else None,
        fsrs_settings=template_schedule.SETTINGS_HASH,
        execution=found.execution.get(card.technique, (0, None))[1],
        execution_settings=executed.SETTINGS_HASH,
    )
    log.append(prediction)
    return prediction


def _pending(
    held: list[Prediction], chosen: Pick, card: Card, found: Gathered
) -> Prediction | None:
    """The latest prediction about the same act that no outcome has met yet."""
    same = [
        one
        for one in held
        if (one.act, one.card_id, one.template_id, one.problem_id)
        == (chosen.act, card.id, chosen.template_id, chosen.problem_id)
    ]
    if not same:
        return None
    last = max(same, key=lambda one: one.created_at)
    if chosen.template_id:
        met = any(r.at > last.created_at for r in found.reviews.get(chosen.template_id, []))
    elif chosen.problem_id:
        met = any(
            a.problem_id == chosen.problem_id and a.finished_at > last.created_at
            for a in found.attempts
        )
    else:
        run = found.runs.get(card.id)
        met = run is not None and run.started_at > last.created_at
    return None if met else last

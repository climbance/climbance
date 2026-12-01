"""The board's pick, gathered from the stores as the cards list is, and the
prediction stored as the user takes it: `api/predictions.md`."""

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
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
from climb.graduation import Slip, failed_sittings, reading, slips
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
from climb.problems import ProblemStore
from climb.schema import (
    Act,
    Attempt,
    AttemptClaim,
    Card,
    CardRun,
    Cause,
    Prediction,
    Problem,
    ProblemHead,
    Rank,
    RecallAttempt,
    SelfLabel,
    Sitting,
)
from climb.solution_claims import named_heads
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
    """The cards, the user's log and the started cards' ladders, read once for
    the cards list and the pick."""

    chosen: Pick | None
    cards: list[Card]
    readings: list[CardReading]  # in the cards' order
    ladders: dict[str, Ladder]  # by slug, a started card's alone
    reached: set[str]  # the slugs of the cards met
    # the problems the user's log names, whole, and every head a ladder read
    problems: dict[str, ProblemHead]
    heads: dict[str, ProblemHead]
    attempts: list[Attempt]
    claims: dict[str, AttemptClaim]  # standing, by attempt id; read when picking
    labels: dict[str, SelfLabel]  # standing, by attempt id
    runs: dict[str, CardRun]  # the open run per card id
    recalls: dict[str, list[RecallAttempt]]  # by card id
    slipped: frozenset[Slip]
    reviews: dict[str, list[Review]]
    execution: dict[str, tuple[int, float | None]]
    now: datetime


def user_slips(
    root: Root,
    user_id: str,
    problems: Mapping[str, Problem | ProblemHead],
    attempts: list[Attempt],
    cards: list[Card] | None = None,
    standing: dict[str, SelfLabel] | None = None,
) -> frozenset[Slip]:
    """The user's failed sittings that held the form, read from the standing
    self-labels and the measured diagnoses. Only a failed sitting on a
    template's problem can slip, so a log holding none reads no diagnosis."""
    log = AttemptLog(root)
    failed = failed_sittings(attempts, problems)
    if not failed:
        return frozenset()
    if standing is None:
        standing = latest_by_attempt(log.self_labels(user_id))
    labels = {key: one.mode for key, one in standing.items()}
    ended = {submitted[-1].id for _, submitted in failed}
    found = log.diagnosed(ended - labels.keys())
    diagnosed: dict[str, Cause] = {}
    if found:
        held = CardStore(root).all() if cards is None else cards
        templates = {one.id: one for card in held for one in card.templates}
        # a diagnosis is trusted by the request it answered, built from the
        # problem's statement, so the problems it names are read as stored
        named = {one.attempt_id for one in found}
        asked = {one.problem_id for one in attempts if one.id in named}
        whole = {one.id: one for one in ProblemStore(root).named(asked)}
        diagnosed = measured_causes(whole, templates, attempts, found)
    return slips(attempts, problems, labels, diagnosed)


def logged_problems(
    root: Root, attempts: list[Attempt], sittings: list[Sitting], runs: Iterable[CardRun]
) -> list[ProblemHead]:
    """The problems the user's attempts, sittings and runs' probes name, read
    as heads by id."""
    named = {one.problem_id for one in attempts} | {one.problem_id for one in sittings}
    named |= {probe.problem_id for run in runs for probe in run.probes}
    return named_heads(root, named)[0]


def ladders_corpus(
    root: Root,
    cards: list[Card],
    attempts: list[Attempt],
    sittings: list[Sitting],
    named: Sequence[Problem | ProblemHead],
    **wanted: bool,
) -> Corpus:
    """The corpus the cards' ladders read, bounded by them: `ladder_rows.py`."""
    return bounded(
        root,
        cards,
        Wanted(
            named=[ProblemHead.model_validate(one) for one in named],
            tried={one.problem_id for one in attempts},
            skipped=_unsubmitted(sittings, attempts),
            **wanted,
        ),
    )


def _unsubmitted(sittings: Iterable[Sitting], attempts: Iterable[Attempt]) -> set[str]:
    """The problems some sitting ended with no submission on: a run skipped
    none other, so their count bounds the rows a ladder skips past."""
    submitted = {one.sitting_id for one in attempts}
    return {one.problem_id for one in sittings if one.id not in submitted}


def started_ladders(
    root: Root,
    cards: list[Card],
    runs: dict[str, CardRun],
    attempts: list[Attempt],
    sittings: list[Sitting],
    named: Sequence[Problem | ProblemHead],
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


def gathered(root: Root, user_id: str, *, picking: bool) -> Gathered:
    """Everything the cards list reads, and the pick where `picking`: the
    board reads both from one gathering, `api/README.md`."""
    log = AttemptLog(root)
    attempts = log.attempts(user_id)
    labels = latest_by_attempt(log.self_labels(user_id))
    claims = standing_attempt_claims(log.claims(user_id)) if picking else {}
    cards = CardStore(root).headed()
    runs = CardRunLog(root).opened(user_id)
    every = RecallLog(root).all(user_id)
    recalls: dict[str, list[RecallAttempt]] = defaultdict(list)
    for one in every:
        recalls[one.card_id].append(one)
    sittings = SittingStore(root).all(user_id)
    problems = logged_problems(root, attempts, sittings, runs.values())
    by_id = {one.id: one for one in problems}
    slipped = user_slips(root, user_id, by_id, attempts, cards, labels)
    read = executed.execution(attempts, by_id, claims, labels) if picking else {}
    corpus, held = started_ladders(root, cards, runs, attempts, sittings, problems, written=picking)
    reached = {
        card.slug
        for card in cards
        if card.slug in held and met(runs[card.id], held[card.slug].rungs, attempts, by_id)
    }
    deep = depths(cards)
    readings: list[CardReading] = []
    for card in cards:
        run = runs.get(card.id)
        rungs = held[card.slug].rungs if card.slug in held else []
        state, upcoming = reading(card, run, rungs, attempts, by_id, recalls[card.id], slipped)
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
    found_reviews = reviews(every, attempts, by_id) if picking else {}
    now = datetime.now(UTC)
    heads = {one.id: one for one in corpus.problems}
    chosen = pick(readings, found_reviews, heads.values(), attempts, now) if picking else None
    return Gathered(
        chosen=chosen,
        cards=cards,
        readings=readings,
        ladders=held,
        reached=reached,
        problems=by_id,
        heads=heads,
        attempts=attempts,
        claims=claims,
        labels=labels,
        runs=runs,
        recalls=recalls,
        slipped=slipped,
        reviews=found_reviews,
        execution=read,
        now=now,
    )


def board_pick(found: Gathered) -> BoardPick | None:
    """The gathered pick, named as the board shows it."""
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
    found = gathered(root, user_id, picking=True)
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

"""The board's pick, gathered from the stores as the cards list is, and the
prediction stored as the user takes it: `api/predictions.md`."""

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from weakref import WeakKeyDictionary

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from climb import template_schedule
from climb.api.context import Root, UserId
from climb.attempt_claims import standing_attempt_claims
from climb.board import ability as abilities
from climb.cards import CardStore
from climb.cards.graph import depths
from climb.diagnosing import measured_causes
from climb.glicko import Rated
from climb.graduation import Slip, failed_sittings, fold, slips
from climb.grouping import DerivedSitting, derived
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
    TestRunLog,
    TimerStore,
    latest_by_attempt,
)
from climb.measured import Logged, held_abilities
from climb.pick import CardReading, Pick, offers
from climb.problems import ProblemStore
from climb.ratings import Scored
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
    TestRunHead,
)
from climb.solution_claims import named_heads
from climb.storage import Database, version_of
from climb.template_schedule import recall_probability, reviews

router = APIRouter()


class BoardPick(BaseModel):
    """The pick or an offer under it, named as the board shows it."""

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
    offers: list[Pick]  # the pick first, then every other offer in its order
    cards: list[Card]
    readings: list[CardReading]  # in the cards' order
    ladders: dict[str, Ladder]  # by slug, a started card's alone
    # by slug: how many rungs a start would draw, shared by every user
    sizes: dict[str, int]
    reached: set[str]  # the slugs of the cards met
    # the problems the user's log names, whole, and every head a ladder read
    problems: dict[str, ProblemHead]
    heads: dict[str, ProblemHead]
    attempts: list[Attempt]
    ran: list[TestRunHead]  # the test runs the sittings are derived with
    claims: dict[str, AttemptClaim]  # standing, by attempt id
    labels: dict[str, SelfLabel]  # standing, by attempt id
    runs: dict[str, CardRun]  # the open run per card id
    recalls: dict[str, list[RecallAttempt]]  # by card id
    slipped: frozenset[Slip]
    reviews: dict[str, list[Review]]
    abilities: dict[str, tuple[Rated, int]]  # by technique, with its games
    now: datetime


def user_slips(
    root: Root,
    user_id: str,
    problems: Mapping[str, Problem | ProblemHead],
    attempts: list[Attempt],
    cards: list[Card] | None = None,
    standing: dict[str, SelfLabel] | None = None,
    ran: Sequence[TestRunHead] = (),
) -> frozenset[Slip]:
    """The user's failed sittings that held the form, read from the standing
    self-labels and the measured diagnoses. Only a failed sitting on a
    template's problem can slip, so a log holding none reads no diagnosis."""
    log = AttemptLog(root)
    failed = failed_sittings(attempts, problems, ran=ran)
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
    return slips(attempts, problems, labels, diagnosed, ran=ran)


def logged_problems(
    root: Root,
    attempts: list[Attempt],
    sat: Sequence[DerivedSitting],
    runs: Iterable[CardRun],
) -> list[ProblemHead]:
    return scored_problems(root, attempts, sat, runs)[0]


def scored_problems(
    root: Root,
    attempts: list[Attempt],
    sat: Sequence[DerivedSitting],
    runs: Iterable[CardRun],
) -> tuple[list[ProblemHead], dict[str, Scored]]:
    """The problems the user's attempts, sittings and runs' probes name, read
    as heads by id, and each one's standing score where it has one."""
    named = {one.problem_id for one in attempts} | {one.problem_id for one in sat}
    named |= {probe.problem_id for run in runs for probe in run.probes}
    return named_heads(root, named)


def ladders_corpus(
    root: Root,
    cards: list[Card],
    attempts: list[Attempt],
    sat: Sequence[DerivedSitting],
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
            skipped={one.problem_id for one in sat if not one.attempts},
            **wanted,
        ),
    )


def started_ladders(
    root: Root,
    cards: list[Card],
    runs: dict[str, CardRun],
    attempts: list[Attempt],
    sat: Sequence[DerivedSitting],
    named: Sequence[Problem | ProblemHead],
    **wanted: bool,
) -> tuple[Corpus, dict[str, Ladder]]:
    """The ladder of each card the user started, by slug, and the corpus they
    read. A card with no run is not started and not met whatever its ladder
    holds, so none is built for it."""
    started = [card for card in cards if card.id in runs]
    corpus = ladders_corpus(root, started, attempts, sat, named, **wanted)
    return corpus, {
        card.slug: corpus.ladder(card, attempts, since=runs[card.id].started_at, held=sat)
        for card in started
    }


# per handle, since a test's handle empties the store it reads
_SIZES: WeakKeyDictionary[Database, tuple[int, dict[str, int]]] = WeakKeyDictionary()


def ladder_sizes(root: Root, cards: list[Card]) -> dict[str, int]:
    """Each card's rung count as a learner with no log draws it, counted once
    per corpus version: `api/README.md`, Corpus reads."""
    with root.connect() as conn:
        version = version_of(conn)
    kept = _SIZES.get(root)
    if kept and kept[0] == version:
        return kept[1]
    corpus = ladders_corpus(root, cards, [], [], [])
    sizes = {card.slug: len(corpus.ladder(card, []).rungs) for card in cards}
    _SIZES[root] = (version, sizes)
    return sizes


def gathered(root: Root, user_id: str, *, picking: bool) -> Gathered:
    """Everything the cards list reads, and the pick where `picking`: the
    board reads both from one gathering, `api/README.md`."""
    log = AttemptLog(root)
    attempts = log.attempts(user_id)
    labels = latest_by_attempt(log.self_labels(user_id))
    claims = standing_attempt_claims(log.claims(user_id))
    cards = CardStore(root).headed()
    runs = CardRunLog(root).opened(user_id)
    every = RecallLog(root).all(user_id)
    recalls: dict[str, list[RecallAttempt]] = defaultdict(list)
    for one in every:
        recalls[one.card_id].append(one)
    ran = TestRunLog(root).heads(user_id)
    stored = SittingStore(root).all(user_id)
    sat = derived(attempts, ran, timers=TimerStore(root).all(user_id), stored=stored)
    problems, stands = scored_problems(root, attempts, sat, runs.values())
    by_id = {one.id: one for one in problems}
    slipped = user_slips(root, user_id, by_id, attempts, cards, labels, ran)
    now = datetime.now(UTC)
    # a card's row shows its technique's ability, so every read replays them
    logged = Logged(
        stands=stands,
        problems=by_id,
        attempts=attempts,
        sittings=stored,
        ran=ran,
        claims=claims,
        labels=labels,
    )
    read, _ = held_abilities(logged, now)
    corpus, held = started_ladders(root, cards, runs, attempts, sat, problems, written=picking)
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
        state, waits, due = fold(
            card, run, rungs, attempts, by_id, recalls[card.id], slipped, ran=ran
        )
        readings.append(
            CardReading(
                card=card,
                depth=deep[card.slug],
                locked=run is None and bool(unmet(card, reached)),
                run=run,
                rungs=rungs,
                state=state,
                next=waits.checks[0] if waits.checks else due,
                ability=read[card.technique][0].rating if card.technique in read else None,
                waits=waits,
            )
        )
    found_reviews = reviews(every, attempts, by_id, ran=ran) if picking else {}
    heads = {one.id: one for one in corpus.problems}
    offered = offers(readings, found_reviews, heads.values(), attempts, now) if picking else []
    return Gathered(
        chosen=offered[0] if offered else None,
        offers=offered,
        cards=cards,
        readings=readings,
        ladders=held,
        sizes=ladder_sizes(root, cards),
        reached=reached,
        problems=by_id,
        heads=heads,
        attempts=attempts,
        ran=ran,
        claims=claims,
        labels=labels,
        runs=runs,
        recalls=recalls,
        slipped=slipped,
        reviews=found_reviews,
        abilities=read,
        now=now,
    )


def board_pick(found: Gathered) -> BoardPick | None:
    """The gathered pick, named as the board shows it."""
    return board_offer(found, found.chosen) if found.chosen else None


def board_offer(found: Gathered, offer: Pick) -> BoardPick:
    card = next(one for one in found.cards if one.slug == offer.card_slug)
    template = next((one for one in card.templates if one.id == offer.template_id), None)
    problem = found.heads.get(offer.problem_id) if offer.problem_id else None
    return BoardPick(
        rank=offer.rank,
        act=offer.act,
        probe=offer.probe,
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
    held = abilities.ability(found.abilities, card.technique)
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
        ability=held.rating if held else None,
        ability_deviation=held.deviation if held else None,
        ability_settings=abilities.SETTINGS_HASH,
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

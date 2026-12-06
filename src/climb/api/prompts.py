"""The recall trainer's reads: the template asked for, its hints, and the
check a recall before it opens moves. `api/recall.md`."""

from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from climb.api.context import Root, UserId
from climb.api.picks import user_slips
from climb.cards import CardStore
from climb.graduation import checks
from climb.grouping import held
from climb.ladder import ladder
from climb.log import AttemptLog, CardRunLog, RecallLog, TestRunLog
from climb.matches import MatchLog
from climb.recall import drawn, reveal, signature
from climb.schema import Card, Hint, Template
from climb.solution_claims import load_problems
from climb.solutions import SolutionLog
from climb.storage import Database

router = APIRouter()


class Named(BaseModel):
    """One template of the card, as the trainer lists it: what it is called,
    whether it is optional, and whether a case can check a reproduction of
    it."""

    slug: str
    title: str
    optional: bool
    recallable: bool


class ShownCase(BaseModel):
    """One case a recall is checked against, as the result's details name it."""

    args: list[Any]
    expected: Any


class Prompted(BaseModel):
    """What the trainer shows: the template it asks for, its trigger, the
    signature its cases call and the card's templates to switch between. The
    form is withheld, and typing it from memory is the recall being
    measured."""

    template_slug: str
    title: str
    trigger: str
    signature: str
    templates: list[Named]
    # the asked template's spaced check while the card waits for it, which a
    # recall before it opens moves: `web-app/pages/cards/recall/`
    check_opens: datetime | None = None
    # in the order a run's results name them by position. The cases test the
    # form and print none of it, so they are served with the prompt
    cases: list[ShownCase] = []


class Hinted(BaseModel):
    hint: Hint
    text: str


# drawn rather than chosen: never recalled first, then least recently recalled
@router.get("/cards/{slug}/recall")
def prompt(root: Root, user_id: UserId, slug: str) -> Prompted:
    card = _card(root, slug)
    template = drawn(card, RecallLog(root).for_card(user_id, card.id))
    if template is None:
        raise HTTPException(status_code=404, detail=f"no template of {slug} carries a case")
    return _prompted(card, template, _check_opens(root, user_id, card, template))


# by slug, as the page's own path is: the trainer names the template it asks
# for, and withholds the form alone
@router.get("/cards/{slug}/recall/{template_slug}")
def asked(root: Root, user_id: UserId, slug: str, template_slug: str) -> Prompted:
    card = _card(root, slug)
    template = _template(card, template_slug)
    return _prompted(card, template, _check_opens(root, user_id, card, template))


def _check_opens(root: Database, user_id: str, card: Card, template: Template) -> datetime | None:
    run = CardRunLog(root).started(user_id, card.id)
    if run is None:
        return None
    problems = load_problems(root)
    attempts = AttemptLog(root).attempts(user_id)
    ran = TestRunLog(root).heads(user_id)
    by_id = {one.id: one for one in problems}
    resolved = ladder(
        card,
        problems,
        SolutionLog(root).solutions(),
        MatchLog(root).matches(),
        attempts,
        since=run.started_at,
        held=held(root, user_id, attempts, ran),
    )
    waited = checks(
        card,
        run,
        resolved.rungs,
        attempts,
        by_id,
        RecallLog(root).for_card(user_id, card.id),
        user_slips(root, user_id, by_id, attempts, ran=ran),
        ran=ran,
    )
    return next((one.opens for one in waited if one.template_id == template.id), None)


# one hint per request, so the page holds nothing it has not been given
@router.get("/cards/{slug}/recall/{template_slug}/hints/{hint}")
def hinted(root: Root, slug: str, template_slug: str, hint: Hint) -> Hinted:
    template = _template(_card(root, slug), template_slug)
    return Hinted(hint=hint, text=reveal(template, hint))


def _prompted(card: Card, template: Template, check_opens: datetime | None) -> Prompted:
    return Prompted(
        check_opens=check_opens,
        template_slug=template.slug,
        title=template.title,
        trigger=template.trigger,
        signature=signature(template),
        cases=[ShownCase(args=one.args, expected=one.expected) for one in template.cases],
        # the card's own order, and no form among them: a user practising one
        # form switches to another without reading the card again
        templates=[
            Named(
                slug=one.slug,
                title=one.title,
                optional=one.optional,
                recallable=bool(one.cases),
            )
            for one in card.templates
        ],
    )


def _template(card: Card, template_slug: str) -> Template:
    found = [one for one in card.templates if one.slug == template_slug]
    if not found:
        raise HTTPException(status_code=404, detail=f"no template {template_slug}")
    return found[0]


def _card(root: Database, slug: str) -> Card:
    found = CardStore(root).by_slug(slug)
    if found is None:
        raise HTTPException(status_code=404, detail=f"no card {slug}")
    return found

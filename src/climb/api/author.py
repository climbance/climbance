"""The routes the author pages read: `web-app/pages/author/README.md`. The
router's dependency guards every route on it, so a route added here needs no
check of its own."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

from climb.api.author_content import (
    AuthorCard,
    AuthorCards,
    AuthorCaseWhole,
    AuthorProblem,
    AuthorProblems,
    author_card,
    author_cards,
    author_case,
    author_problem,
    author_problems,
)
from climb.api.context import Root, author_id
from climb.api.generation_figures import GenerationFigures, generation_figures
from climb.api.inbox_figures import InboxFigures, inbox_figures, waiting_rows
from climb.api.knowledge import snapshot_response
from climb.api.product_figures import ProductFigures, product_figures
from climb.api.spend_figures import SpendFigures, spend_figures
from climb.cards import CardStore
from climb.drafts import DraftStore
from climb.knowledge.seed import seeded_concepts
from climb.matches import MatchLog
from climb.outcomes import OutcomeLog
from climb.schema import Concept
from climb.solution_claims import load_problems
from climb.solutions import SolutionLog
from climb.writing_history import with_landed_problems

router = APIRouter(prefix="/author", dependencies=[Depends(author_id)])

# the author pages, each the last segment of its path and `inbox` for
# `/author`, in the navigation's groups: `web-app/pages/author/README.md`
GROUPS: list[list[str]] = [
    ["inbox"],
    ["questions", "lessons", "cards", "problems"],
    ["product", "generation", "spend"],
]


class AuthorArea(BaseModel):
    groups: list[list[str]]
    # the inbox's waiting rows that count something
    waiting: int


@router.get("")
def area(root: Root, user_id: Annotated[str, Depends(author_id)]) -> AuthorArea:
    return AuthorArea(groups=GROUPS, waiting=waiting_rows(root, user_id))


@router.get("/product")
def product(request: Request, root: Root) -> ProductFigures:
    author_users = tuple(
        user_id
        for user_id in (request.app.state.hosted_author, request.app.state.dev_user)
        if user_id is not None
    )
    return product_figures(root, now=datetime.now(UTC), author_users=author_users)


@router.get("/generation")
def generation(root: Root) -> GenerationFigures:
    return generation_figures(
        with_landed_problems(OutcomeLog(root)),
        DraftStore(root).all(),
        load_problems(root),
        SolutionLog(root).solutions(),
        MatchLog(root).matches(),
        CardStore(root).all(),
        now=datetime.now(UTC),
    )


@router.get("/spend")
def spend(root: Root) -> SpendFigures:
    return spend_figures(root, now=datetime.now(UTC))


@router.get("/inbox")
def inbox(root: Root, user_id: Annotated[str, Depends(author_id)]) -> InboxFigures:
    return inbox_figures(root, user_id, now=datetime.now(UTC))


@router.get("/concepts/{module}/{slug}")
def concept(root: Root, module: str, slug: str) -> Concept:
    found = seeded_concepts(module, root=root, slug=slug)
    if not found:
        raise HTTPException(status_code=404, detail=f"no concept {slug} in {module}")
    return found[0]


@router.get("/knowledge/snapshot")
def knowledge_snapshot(request: Request, root: Root) -> Response:
    """The full published bank, including levels outside the learner release."""
    return snapshot_response(request, root, foundations=False)


@router.get("/cards")
def cards(root: Root) -> AuthorCards:
    return author_cards(root)


@router.get("/cards/{slug}")
def card(root: Root, slug: str) -> AuthorCard:
    found = author_card(root, slug)
    if found is None:
        raise HTTPException(status_code=404, detail=f"no card {slug}")
    return found


@router.get("/problems")
def problems(root: Root) -> AuthorProblems:
    return author_problems(root)


@router.get("/problems/{problem_id}")
def problem(root: Root, problem_id: str) -> AuthorProblem:
    found = author_problem(root, problem_id)
    if found is None:
        raise HTTPException(status_code=404, detail=f"no problem {problem_id}")
    return found


@router.get("/problems/{problem_id}/cases/{case_id}")
def problem_case(root: Root, problem_id: str, case_id: str) -> AuthorCaseWhole:
    found = author_case(root, problem_id, case_id)
    if found is None:
        raise HTTPException(status_code=404, detail=f"no case {case_id} on {problem_id}")
    return found

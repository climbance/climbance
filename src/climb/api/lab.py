"""The lab's routes: `api/lab.md`. The router's dependency guards every route
on it, so a route added here needs no check of its own."""

from fastapi import APIRouter
from pydantic import BaseModel

from climb.api.context import Feature, switched_on

router = APIRouter(prefix="/lab", dependencies=[switched_on(Feature.LAB)])

STARTER = '''\
def split(report: str) -> list[str]:
    """Split a report into passages, one per paragraph."""
    return [part.strip() for part in report.split("\\n\\n") if part.strip()]
'''


class Starter(BaseModel):
    code: str


@router.get("/starter")
def starter() -> Starter:
    return Starter(code=STARTER)

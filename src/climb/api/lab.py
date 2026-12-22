"""The lab's routes: `api/lab.md`. The router's dependency guards every route
on it, so a route added here needs no check of its own."""

import logging
import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, JsonValue

from climb.api.context import Feature, switched_on
from climb.lab.session import SessionFailed
from climb.lab.system import Connection, InvalidSystem, System, SystemRun, run_request

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/lab", dependencies=[switched_on(Feature.LAB)])

SPLITTER = '''\
def split(report: str) -> list[str]:
    """Split a report into passages, one per paragraph."""
    return [part.strip() for part in report.split("\\n\\n") if part.strip()]
'''


class Starter(BaseModel):
    """The system the lab opens on, and the inputs of its first request."""

    system: System
    inputs: dict[str, JsonValue]


STARTER = Starter(
    system=System(
        inputs=["report"],
        workers={"splitter": SPLITTER},
        connections=[Connection(source="report", worker="splitter", input="report")],
        output="splitter",
    ),
    inputs={"report": "The first paragraph.\n\nThe second paragraph."},
)


@router.get("/starter")
def starter() -> Starter:
    return STARTER


class LabRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    system: System
    inputs: dict[str, JsonValue]


# async: the run waits seconds on the broker, `api/README.md`, Routes that wait
@router.post("/requests")
async def requested(body: LabRequest) -> SystemRun:
    try:
        return await run_request(body.system, body.inputs, broker=os.environ.get("CLIMB_BROKER"))
    except InvalidSystem as invalid:
        raise HTTPException(422, str(invalid)) from None
    except SessionFailed as fault:
        logger.warning("a lab request got no sandbox: %s", fault)
        raise HTTPException(503, "The sandbox did not finish the request. Try again.") from fault

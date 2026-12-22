"""The lab's routes: `api/lab.md`. The router's dependency guards every route
on it, so a route added here needs no check of its own."""

import logging
import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, JsonValue

from climb.api.context import Feature, switched_on
from climb.lab.session import SessionFailed
from climb.lab.starter import STARTER, Starter
from climb.lab.system import InvalidSystem, System, SystemRun, run_request

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/lab", dependencies=[switched_on(Feature.LAB)])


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

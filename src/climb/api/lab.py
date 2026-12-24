"""The lab's routes: `api/lab.md`. The router's dependency guards every route
on it, so a route added here needs no check of its own."""

import logging
import os
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from climb.api.context import Feature, Root, UserId, switched_on
from climb.lab.recorded import RecordedRequest, ReusedId, answered, latest
from climb.lab.session import SessionFailed
from climb.lab.starter import STARTER, Starter
from climb.lab.system import InvalidSystem, System

type ClientId = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[\w-]+$")]

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/lab", dependencies=[switched_on(Feature.LAB)])


@router.get("/starter")
def starter() -> Starter:
    return STARTER


class LabSend(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # minted by the page, so a repeated send is recorded once
    client_id: ClientId
    system: System
    inputs: dict[str, JsonValue]


# async: the run waits seconds on the broker, `api/README.md`, Routes that wait
@router.post("/requests")
async def requested(body: LabSend, root: Root, user_id: UserId) -> RecordedRequest:
    try:
        return await answered(
            root, user_id, body.client_id, body.system, body.inputs,
            broker=os.environ.get("CLIMB_BROKER"),
        )  # fmt: skip
    except InvalidSystem as invalid:
        raise HTTPException(422, str(invalid)) from None
    except ReusedId as reused:
        raise HTTPException(409, str(reused)) from None
    except SessionFailed as fault:
        logger.warning("a lab request got no sandbox: %s", fault)
        raise HTTPException(503, "The sandbox did not finish the request. Try again.") from fault


@router.get("/requests/latest")
def latest_request(root: Root, user_id: UserId) -> RecordedRequest | None:
    return latest(root, user_id)

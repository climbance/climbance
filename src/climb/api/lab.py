"""The lab's routes: `api/lab.md`. The router's dependency guards every route
on it, so a route added here needs no check of its own."""

import logging
import os
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from climb.api.context import Feature, Root, UserId, switched_on
from climb.lab.current import LabMissing, LabStore, Moved, Versions
from climb.lab.recorded import INPUTS_BYTES, RecordedRequest, answered, latest, revisions
from climb.lab.session import SessionFailed
from climb.lab.store import WorkerRevision
from climb.lab.system import InvalidSystem
from climb.schema.lab import Lab

type ClientId = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[\w-]+$")]

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[switched_on(Feature.LAB)])


MOVED = "The lab changed on another device."
MISSING = "There is no such lab."


@router.get("/lab")
def lab(root: Root, user_id: UserId) -> Lab:
    return LabStore(root).opened(user_id)


# no null character, which a text column refuses
NO_NULL = r"^[^\x00]*$"


class WorkerEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(max_length=65_536, pattern=NO_NULL)
    # the version the edit was made on
    version: int


class InputEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(max_length=INPUTS_BYTES, pattern=NO_NULL)
    version: int


class Saved(BaseModel):
    version: int


@router.put("/labs/{lab_id}/workers/{name}")
def worker_saved(lab_id: str, name: str, body: WorkerEdit, root: Root, user_id: UserId) -> Saved:
    try:
        return Saved(
            version=LabStore(root).save_worker(user_id, lab_id, name, body.code, body.version)
        )
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None


@router.put("/labs/{lab_id}/inputs/{name}")
def input_saved(lab_id: str, name: str, body: InputEdit, root: Root, user_id: UserId) -> Saved:
    try:
        return Saved(
            version=LabStore(root).save_input(user_id, lab_id, name, body.text, body.version)
        )
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None


class LabSend(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # minted by the page, so a repeated send is recorded once
    client_id: ClientId
    versions: Versions


# async: the run waits seconds on the broker, `api/README.md`, Routes that wait
@router.post("/labs/{lab_id}/requests")
async def requested(lab_id: str, body: LabSend, root: Root, user_id: UserId) -> RecordedRequest:
    try:
        return await answered(
            root,
            user_id,
            lab_id,
            body.client_id,
            body.versions,
            broker=os.environ.get("CLIMB_BROKER"),
        )
    except InvalidSystem as invalid:
        raise HTTPException(422, str(invalid)) from None
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except SessionFailed as fault:
        logger.warning("a lab request got no sandbox: %s", fault)
        raise HTTPException(503, "The sandbox did not finish the request. Try again.") from fault


@router.get("/labs/{lab_id}/requests/latest")
def latest_request(lab_id: str, root: Root, user_id: UserId) -> RecordedRequest | None:
    try:
        return latest(root, user_id, lab_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.get("/labs/{lab_id}/workers/{name}/revisions")
def worker_revisions(lab_id: str, name: str, root: Root, user_id: UserId) -> list[WorkerRevision]:
    try:
        return revisions(root, user_id, lab_id, name)
    except LabMissing:
        raise HTTPException(404, MISSING) from None

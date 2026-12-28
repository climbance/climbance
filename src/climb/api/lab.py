"""The lab's routes: `api/lab.md`. The router's dependency guards every route
on it, so a route added here needs no check of its own."""

import contextlib
import logging
import os
from collections.abc import AsyncGenerator
from typing import Annotated

from anyio import from_thread
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from climb.api.context import Feature, Root, UserId, author, switched_on
from climb.lab.applying import applied
from climb.lab.challenges import ScenarioStore
from climb.lab.checking import LabChecks, NothingToCheck
from climb.lab.checks import RecordedCheck
from climb.lab.connecting import ConnectionChanges, reconnected
from climb.lab.copying import CopiedWorkers, OriginalGone, copied
from climb.lab.current import LabMissing, LabStore, Moved, NameRefused, Versions
from climb.lab.placing import (
    NewWorker,
    RemovedWorkers,
    RestoredWorkers,
    WorkersFull,
    placed,
    removed,
    restored,
)
from climb.lab.recorded import RecordedRequest, RecordedTexts
from climb.lab.running import INPUTS_BYTES, LabRuns, Told
from climb.lab.scenario import ListedLab, OfferedScenario, OpenedLab, Scenarios
from climb.lab.session import SandboxBusy, SessionFailed
from climb.lab.steps import Busy
from climb.lab.store import LabHistory
from climb.lab.system import InvalidSystem
from climb.schema.lab import EditedWorker, Lab, LabConnections, LabPlaces, LabWorkerRevision, Place

type ClientId = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[\w-]+$")]

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[switched_on(Feature.LAB)])


def _runs(request: Request) -> LabRuns:
    return request.app.state.lab_runs


type Runs = Annotated[LabRuns, Depends(_runs)]


def _checks(request: Request) -> LabChecks:
    return request.app.state.lab_checks


type Checks = Annotated[LabChecks, Depends(_checks)]


def _edited(checks: LabChecks, user_id: str, lab_id: str) -> None:
    """Ends a check whose system the edit changed, from a route on a thread."""
    from_thread.run(checks.edited, user_id, lab_id)


def _scenarios(root: Root) -> Scenarios:
    return ScenarioStore(root).shown()


type Known = Annotated[Scenarios, Depends(_scenarios)]

BUSY = "A request is already running in this lab."
CHECKING = "A check is already running in this lab."
SANDBOX_BUSY = "The lab is busy. Your draft is kept, so apply it again in a moment."
MOVED = "The lab changed on another device."
MISSING = "There is no such lab."


def _busy(runs: LabRuns, lab_id: str) -> str:
    return CHECKING if lab_id in runs.checking else BUSY


@router.get("/lab/scenarios")
def scenarios(request: Request, root: Root, user_id: UserId) -> list[OfferedScenario]:
    # without the systems: a page reads one in the lab it was copied to
    return ScenarioStore(root).offered(drafts=author(request, user_id))


@router.get("/labs")
def listed(root: Root, user_id: UserId, known: Known) -> list[ListedLab]:
    return LabStore(root).listed(user_id, known)


class LabCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # minted by the page, so a repeated create makes one lab
    client_id: ClientId
    scenario: str


@router.post("/labs")
def created(
    body: LabCreate, request: Request, root: Root, user_id: UserId, known: Known
) -> OpenedLab:
    drafts = author(request, user_id)
    scenario = ScenarioStore(root).startable(body.scenario, drafts=drafts)
    # asked even with no scenario: a repeated create answers the lab it made
    lab = LabStore(root).created(user_id, scenario, body.client_id)
    if lab is None:
        raise HTTPException(404, "There is no such scenario.")
    return _opened(lab, known)


@router.get("/labs/{lab_id}")
def one_lab(lab_id: str, root: Root, user_id: UserId, known: Known) -> OpenedLab:
    try:
        return _opened(LabStore(root).get(user_id, lab_id), known)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


def _opened(lab: Lab, known: Scenarios) -> OpenedLab:
    return OpenedLab(**dict(lab), about=known.get(lab.scenario))


# no null character, which a text column refuses
NO_NULL = r"^[^\x00]*$"


class DraftEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    draft: str = Field(max_length=65_536, pattern=NO_NULL)
    # the version the edit was made on
    draft_version: int


class InputEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(max_length=INPUTS_BYTES, pattern=NO_NULL)
    version: int


class Saved(BaseModel):
    version: int


@router.put("/labs/{lab_id}/workers/{part_id}")
def draft_saved(lab_id: str, part_id: str, body: DraftEdit, root: Root, user_id: UserId) -> Saved:
    edit = body.draft, body.draft_version
    try:
        return Saved(version=LabStore(root).save_draft(user_id, lab_id, part_id, *edit))
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None


class DraftApply(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # of the draft the page shows, which is the one applied
    draft_version: int
    # the one the page shows, whose place the draft takes
    worker_revision: int


# async: loading the code waits on the broker, `api/README.md`, Routes that wait
@router.post("/labs/{lab_id}/workers/{part_id}/apply")
async def draft_applied(
    lab_id: str, part_id: str, body: DraftApply, root: Root, checks: Checks, user_id: UserId
) -> EditedWorker:
    broker = os.environ.get("CLIMB_BROKER")
    try:
        worker = await applied(
            LabStore(root),
            user_id,
            lab_id,
            part_id,
            body.draft_version,
            body.worker_revision,
            broker=broker,
        )
        await checks.edited(user_id, lab_id)
        return worker
    except InvalidSystem as invalid:
        raise HTTPException(422, str(invalid)) from None
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except SandboxBusy:
        raise HTTPException(503, SANDBOX_BUSY) from None
    except SessionFailed as fault:
        logger.warning("a lab's code got no sandbox: %s", fault)
        raise HTTPException(503, "The sandbox did not load the code. Try again.") from fault


@router.put("/labs/{lab_id}/inputs/{part_id}")
def input_saved(lab_id: str, part_id: str, body: InputEdit, root: Root, user_id: UserId) -> Saved:
    try:
        return Saved(
            version=LabStore(root).save_input(user_id, lab_id, part_id, body.text, body.version)
        )
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None


class WorkerName(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(max_length=1024)


@router.put("/labs/{lab_id}/workers/{part_id}/name")
def worker_renamed(
    lab_id: str, part_id: str, body: WorkerName, root: Root, user_id: UserId
) -> WorkerName:
    try:
        return WorkerName(name=LabStore(root).rename(user_id, lab_id, part_id, body.name))
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except NameRefused as refused:
        raise HTTPException(422, str(refused)) from None


class PlacesEdit(LabPlaces):
    """The places of the parts moved together."""

    parts: dict[str, Place] = Field(default={}, max_length=64)
    # a page placing a new lab, which moves no part already placed
    unplaced_only: bool = False


@router.put("/labs/{lab_id}/places")
def places_saved(lab_id: str, body: PlacesEdit, root: Root, user_id: UserId) -> LabPlaces:
    try:
        return LabStore(root).save_places(user_id, lab_id, body, unplaced_only=body.unplaced_only)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.put("/labs/{lab_id}/connections")
def connections_saved(
    lab_id: str, body: ConnectionChanges, root: Root, checks: Checks, user_id: UserId
) -> LabConnections:
    try:
        connections = reconnected(LabStore(root), user_id, lab_id, body)
        _edited(checks, user_id, lab_id)
        return connections
    except InvalidSystem as invalid:
        raise HTTPException(422, str(invalid)) from None
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None


@router.post("/labs/{lab_id}/workers")
def worker_placed(lab_id: str, body: NewWorker, root: Root, checks: Checks, user_id: UserId) -> Lab:
    try:
        lab = placed(LabStore(root), user_id, lab_id, body)
        _edited(checks, user_id, lab_id)
        return lab
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except (WorkersFull, InvalidSystem) as refused:
        raise HTTPException(422, str(refused)) from None


@router.post("/labs/{lab_id}/workers/copy")
def workers_copied(
    lab_id: str, body: CopiedWorkers, root: Root, checks: Checks, user_id: UserId
) -> Lab:
    try:
        lab = copied(LabStore(root), user_id, lab_id, body)
        _edited(checks, user_id, lab_id)
        return lab
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except OriginalGone as gone:
        raise HTTPException(409, str(gone)) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except (WorkersFull, InvalidSystem) as refused:
        raise HTTPException(422, str(refused)) from None


@router.post("/labs/{lab_id}/workers/remove")
def workers_removed(
    lab_id: str, body: RemovedWorkers, root: Root, checks: Checks, user_id: UserId
) -> Lab:
    try:
        lab = removed(LabStore(root), user_id, lab_id, body)
        _edited(checks, user_id, lab_id)
        return lab
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except InvalidSystem as invalid:
        raise HTTPException(422, str(invalid)) from None


@router.post("/labs/{lab_id}/workers/restore")
def workers_restored(
    lab_id: str, body: RestoredWorkers, root: Root, checks: Checks, user_id: UserId
) -> Lab:
    try:
        lab = restored(LabStore(root), user_id, lab_id, body)
        _edited(checks, user_id, lab_id)
        return lab
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except (NameRefused, WorkersFull, InvalidSystem) as refused:
        raise HTTPException(422, str(refused)) from None


class LabSend(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # minted by the page, so a repeated send is recorded once
    client_id: ClientId
    versions: Versions


@router.post("/labs/{lab_id}/requests")
async def requested(lab_id: str, body: LabSend, runs: Runs, user_id: UserId) -> RecordedRequest:
    try:
        return await runs.send(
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
    except Busy:
        raise HTTPException(409, _busy(runs, lab_id)) from None


@router.get("/labs/{lab_id}/requests/latest")
def latest_request(lab_id: str, runs: Runs, user_id: UserId) -> RecordedRequest | None:
    try:
        return runs.latest(user_id, lab_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.get("/labs/{lab_id}/requests/{request_id}")
def one_request(lab_id: str, request_id: str, runs: Runs, user_id: UserId) -> RecordedRequest:
    try:
        return runs.get(user_id, lab_id, request_id)
    except LabMissing:
        raise HTTPException(404, "There is no such request.") from None


@router.get("/labs/{lab_id}/requests/{request_id}/calls/{call_id}")
def call_texts(
    lab_id: str, request_id: str, call_id: str, runs: Runs, user_id: UserId
) -> RecordedTexts:
    try:
        return runs.texts(user_id, lab_id, request_id, call_id)
    except LabMissing:
        raise HTTPException(404, "There is no such call.") from None


@router.post("/labs/{lab_id}/requests/{request_id}/cancel")
async def cancelled(lab_id: str, request_id: str, runs: Runs, user_id: UserId) -> RecordedRequest:
    try:
        return await runs.cancel(user_id, lab_id, request_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.post("/labs/{lab_id}/requests/{request_id}/fast-forward")
async def fast_forwarded(
    lab_id: str, request_id: str, runs: Runs, user_id: UserId
) -> RecordedRequest:
    try:
        return await runs.fast_forward(user_id, lab_id, request_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.post("/labs/{lab_id}/checks")
async def check_started(
    lab_id: str, body: LabSend, runs: Runs, checks: Checks, user_id: UserId
) -> RecordedCheck:
    broker = os.environ.get("CLIMB_BROKER")
    try:
        return await checks.start(user_id, lab_id, body.client_id, body.versions, broker=broker)
    except (InvalidSystem, NothingToCheck) as refused:
        raise HTTPException(422, str(refused)) from None
    except LabMissing:
        raise HTTPException(404, MISSING) from None
    except Moved:
        raise HTTPException(409, MOVED) from None
    except Busy:
        raise HTTPException(409, _busy(runs, lab_id)) from None


@router.get("/labs/{lab_id}/checks/latest")
def latest_check(lab_id: str, runs: Runs, user_id: UserId) -> RecordedCheck | None:
    try:
        return runs.check(user_id, lab_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.post("/labs/{lab_id}/checks/{check_id}/cancel")
async def check_cancelled(
    lab_id: str, check_id: str, checks: Checks, user_id: UserId
) -> RecordedCheck:
    try:
        return await checks.cancel(user_id, lab_id, check_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.post("/labs/{lab_id}/checks/{check_id}/fast-forward")
async def check_fast_forwarded(
    lab_id: str, check_id: str, checks: Checks, user_id: UserId
) -> RecordedCheck:
    try:
        return await checks.fast_forward(user_id, lab_id, check_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None


@router.get("/labs/{lab_id}/changes")
async def changes(lab_id: str, runs: Runs, user_id: UserId) -> StreamingResponse:
    told = runs.changes(user_id, lab_id)
    try:
        first = await anext(told)
    except LabMissing:
        raise HTTPException(404, MISSING) from None

    async def events() -> AsyncGenerator[str]:
        yield _event(first, None)
        before = first
        # the account can be erased while a page watches
        with contextlib.suppress(LabMissing):
            async for each in told:
                yield _event(each, before)
                before = each or before

    # no-transform: a proxy that compresses the stream would hold events back
    headers = {"cache-control": "no-cache, no-transform"}
    return StreamingResponse(events(), media_type="text/event-stream", headers=headers)


def _event(told: Told | None, before: Told | None) -> str:
    # a line starting with a colon is a comment, which a reader skips
    if told is None:
        return ":\n\n"
    said = ""
    # first, so a page knows the check whose request it reads next
    if told.check is not None and (before is None or told.check != before.check):
        said = f"event: check\ndata: {told.check.model_dump_json()}\n\n"
    # a request can hold megabytes, and an edit changes the check alone
    if before is None or told.latest != before.latest:
        latest = "null" if told.latest is None else told.latest.model_dump_json()
        said += f"data: {latest}\n\n"
    return said


@router.get("/labs/{lab_id}/workers/{part_id}/revisions")
def worker_revisions(
    lab_id: str, part_id: str, root: Root, user_id: UserId
) -> list[LabWorkerRevision]:
    try:
        lab = LabStore(root).get(user_id, lab_id)
        if part_id not in {each.id for each in lab.workers}:
            raise LabMissing(part_id)
        return LabHistory(root).codes(lab.id, part_id)
    except LabMissing:
        raise HTTPException(404, MISSING) from None

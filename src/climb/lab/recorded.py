"""One request through a learner's lab, answered from its record:
`docs/architecture/api/lab.md`, The recorded requests."""

import json
from datetime import datetime
from typing import Any

from anyio.to_thread import run_sync
from pydantic import BaseModel, JsonValue

from climb.lab.current import LabMissing, LabStore, Versions, system_of
from climb.lab.store import AlreadyRecorded, LabHistory, WorkerRevision
from climb.lab.system import Connection, InvalidSystem, System, run_request
from climb.schema.lab import LabRequest
from climb.storage import Database

# the most one worker's output may weigh too
INPUTS_BYTES = 1 << 20


class RecordedTrace(BaseModel):
    """One operation. `cut_from` is the output's full size in bytes where a
    part was kept, and `cut_inputs` names the inputs a cut output reached."""

    worker: str
    revision: str
    inputs: dict[str, JsonValue]
    cut_inputs: list[str]
    output: JsonValue
    cut_from: int | None
    error: str | None
    simulated_seconds: float | None


class RecordedRequest(BaseModel):
    """`error` is the failing worker's."""

    id: str
    created_at: datetime
    revision: str
    system: System
    inputs: dict[str, JsonValue]
    output: JsonValue
    error: str | None
    traces: list[RecordedTrace]


async def answered(
    root: Database,
    user_id: str,
    lab_id: str,
    client_id: str,
    versions: Versions,
    *,
    broker: str | None = None,
) -> RecordedRequest:
    history = LabHistory(root)
    lab = await run_sync(LabStore(root).get, user_id, lab_id)
    if (before := await run_sync(history.sent, lab_id, client_id)) is not None:
        return await run_sync(_read, history, before)
    system, inputs = system_of(lab, versions)
    _fits(inputs)
    run = await run_request(system, inputs, broker=broker)
    try:
        record = await run_sync(history.append, lab_id, client_id, system, inputs, run)
    except AlreadyRecorded:
        record = await run_sync(history.sent, lab_id, client_id)
        assert record is not None
    return await run_sync(_read, history, record)


def latest(root: Database, user_id: str, lab_id: str) -> RecordedRequest | None:
    history = LabHistory(root)
    record = history.latest(LabStore(root).get(user_id, lab_id).id)
    return None if record is None else _read(history, record)


def revisions(root: Database, user_id: str, lab_id: str, worker: str) -> list[WorkerRevision]:
    lab = LabStore(root).get(user_id, lab_id)
    if worker not in {each.name for each in lab.workers}:
        raise LabMissing(worker)
    return LabHistory(root).codes(lab.id, worker)


def _fits(inputs: dict[str, JsonValue]) -> None:
    try:
        size = len(json.dumps(inputs, ensure_ascii=False, allow_nan=False).encode())
    except ValueError as unwritable:
        raise InvalidSystem([f"The inputs cannot be kept as JSON: {unwritable}"]) from None
    if size > INPUTS_BYTES:
        raise InvalidSystem([f"The inputs are over the limit of {INPUTS_BYTES} bytes."])


def _read(history: LabHistory, record: LabRequest) -> RecordedRequest:
    """Each operation is read by its own revision, since a request can outlive
    an edit. The system answered is the one the last operation ran on."""
    ran = history.ran(record)
    values: dict[str, Any] = dict(record.inputs)
    cut: set[str] = set()
    traces: list[RecordedTrace] = []
    held = ran[record.revision_id]
    for each in record.operations:
        held = ran[each.revision_id]
        given = {to.input: to.source for to in held.connections if to.worker == each.worker}
        traces.append(
            RecordedTrace(
                worker=each.worker,
                revision=held.revision,
                inputs={name: values[source] for name, source in given.items()},
                cut_inputs=[name for name, source in given.items() if source in cut],
                output=each.output,
                cut_from=each.cut_from,
                error=each.error,
                simulated_seconds=each.simulated_seconds,
            )
        )
        values[each.worker] = each.output
        if each.cut_from is not None:
            cut.add(each.worker)
    error = next((each.error for each in traces if each.error is not None), None)
    return RecordedRequest(
        id=record.id,
        created_at=record.created_at,
        revision=held.revision,
        system=System(
            inputs=held.inputs,
            workers={each.name: each.code for each in held.workers},
            connections=[Connection(**each.model_dump()) for each in held.connections],
            output=held.output,
        ),
        inputs=record.inputs,
        output=None if error is not None else values[held.output],
        error=error,
        traces=traces,
    )

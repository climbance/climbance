"""One request through a learner's lab, answered from its record:
`docs/architecture/api/lab.md`, The recorded requests."""

import json
from datetime import datetime
from typing import Any

from anyio.to_thread import run_sync
from pydantic import BaseModel, JsonValue

from climb.lab.store import AlreadyRecorded, LabHistory
from climb.lab.system import Connection, InvalidSystem, System, run_request
from climb.schema.lab import LabRequest
from climb.storage import Database

# the most one worker's output may weigh too
INPUTS_BYTES = 1 << 20


class ReusedId(ValueError):
    """An id already names a request with other content."""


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
    client_id: str,
    system: System,
    inputs: dict[str, JsonValue],
    *,
    broker: str | None = None,
) -> RecordedRequest:
    history = LabHistory(root)
    if (before := await run_sync(history.sent, user_id, client_id)) is not None:
        return await run_sync(_repeated, history, before, system, inputs)
    _fits(inputs)
    run = await run_request(system, inputs, broker=broker)
    try:
        record = await run_sync(history.append, user_id, client_id, system, inputs, run)
    except AlreadyRecorded:
        first = await run_sync(history.sent, user_id, client_id)
        assert first is not None
        return await run_sync(_repeated, history, first, system, inputs)
    return await run_sync(_read, history, record)


def latest(root: Database, user_id: str) -> RecordedRequest | None:
    history = LabHistory(root)
    record = history.latest(user_id)
    return None if record is None else _read(history, record)


def _fits(inputs: dict[str, JsonValue]) -> None:
    try:
        size = len(json.dumps(inputs, ensure_ascii=False, allow_nan=False).encode())
    except ValueError as unwritable:
        raise InvalidSystem([f"The inputs cannot be kept as JSON: {unwritable}"]) from None
    if size > INPUTS_BYTES:
        raise InvalidSystem([f"The inputs are over the limit of {INPUTS_BYTES} bytes."])


def _repeated(
    history: LabHistory, record: LabRequest, system: System, inputs: dict[str, JsonValue]
) -> RecordedRequest:
    answer = _read(history, record)
    # as text, since Python holds 1 equal to 1.0 and to true
    same = json.dumps(record.inputs, sort_keys=True) == json.dumps(inputs, sort_keys=True)
    if answer.revision != system.revision or not same:
        raise ReusedId("This id already names another request.")
    return answer


def _read(history: LabHistory, record: LabRequest) -> RecordedRequest:
    held = history.revision(record.revision_id)
    system = System(
        inputs=held.inputs,
        workers={each.name: each.code for each in held.workers},
        connections=[Connection(**each.model_dump()) for each in held.connections],
        output=held.output,
    )
    values: dict[str, Any] = dict(record.inputs)
    cut: set[str] = set()
    traces: list[RecordedTrace] = []
    for each in record.operations:
        given = {to.input: to.source for to in system.connections if to.worker == each.worker}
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
        system=system,
        inputs=record.inputs,
        output=None if error is not None else values[system.output],
        error=error,
        traces=traces,
    )

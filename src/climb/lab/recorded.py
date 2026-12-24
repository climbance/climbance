"""A recorded request as the lab's page reads it:
`docs/architecture/api/lab-requests.md`, The recorded requests."""

from datetime import datetime

from pydantic import BaseModel, JsonValue

from climb.lab.clock import Clock
from climb.lab.store import LabHistory
from climb.lab.system import Connection, System
from climb.schema.lab import LabOperation, LabRequest, OperationState, RequestState


class RecordedTrace(BaseModel):
    """One operation. `inputs` holds each value sent to it so far. `cut_from`
    is the output's full size in bytes where a part was kept, and `cut_inputs`
    names the inputs a cut output reached."""

    worker: str
    revision: str
    state: OperationState
    started: float | None
    ended: float | None
    inputs: dict[str, JsonValue]
    cut_inputs: list[str]
    output: JsonValue
    cut_from: int | None
    error: str | None
    simulated_seconds: float | None


class RecordedDelivery(BaseModel):
    """`source` is a system input or a worker. With no `worker`, the delivery
    is the answer's."""

    source: str
    worker: str | None
    input: str | None
    sent: float
    arrives: float


class RecordedRequest(BaseModel):
    """`error` is the failing worker's. `clock` is the lab's simulated time as
    this was read, and it runs no further than `clock_until` before the next
    step."""

    id: str
    created_at: datetime
    revision: str
    system: System
    inputs: dict[str, JsonValue]
    state: RequestState
    started: float
    ended: float | None
    clock: float
    clock_until: float
    output: JsonValue
    error: str | None
    traces: list[RecordedTrace]
    deliveries: list[RecordedDelivery]


def read(history: LabHistory, record: LabRequest, clock: Clock | None = None) -> RecordedRequest:
    """Each operation is read by its own revision, since a request can outlive
    an edit. The system answered is the one the last operation ran on."""
    ran = history.ran(record)
    held = ran[record.operations[-1].revision_id if record.operations else record.revision_id]
    values = {each.id: each for each in record.values}
    returned = {each.operation_id: each for each in record.values if each.operation_id}
    workers = {each.id: each.worker for each in record.operations}
    traces: list[RecordedTrace] = []
    for each in record.operations:
        given = {
            to.input: values[to.value_id]
            for to in record.deliveries
            if to.operation_id == each.id and to.input is not None
        }
        output = returned.get(each.id)
        traces.append(
            RecordedTrace(
                worker=each.worker,
                revision=ran[each.revision_id].revision,
                state=each.state,
                started=each.started,
                ended=each.ended,
                inputs={name: value.value for name, value in given.items()},
                cut_inputs=[name for name, value in given.items() if value.cut_from is not None],
                output=None if output is None else output.value,
                cut_from=None if output is None else output.cut_from,
                error=each.error,
                simulated_seconds=_took(each),
            )
        )
    answer = next(
        (values[each.value_id] for each in record.deliveries if not each.operation_id), None
    )
    now = clock.now if clock is not None else record.ended or record.started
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
        inputs={each.name: each.value for each in record.values if each.name is not None},
        state=record.state,
        started=record.started,
        ended=record.ended,
        clock=now,
        clock_until=now if clock is None else clock.until,
        output=answer.value if answer and record.state is RequestState.FINISHED else None,
        error=next((each.error for each in record.operations if each.error is not None), None),
        traces=traces,
        deliveries=[
            RecordedDelivery(
                source=values[each.value_id].name
                or workers[values[each.value_id].operation_id or ""],
                worker=None if each.operation_id is None else workers[each.operation_id],
                input=each.input,
                sent=each.sent,
                arrives=each.arrives,
            )
            for each in record.deliveries
        ],
    )


def _took(operation: LabOperation) -> float | None:
    """None where the code did not run to its end."""
    if operation.state not in (OperationState.FINISHED, OperationState.FAILED):
        return None
    assert operation.started is not None and operation.ended is not None
    # rounded: a difference of two sums of floats
    return round(operation.ended - operation.started, 6)

"""A recorded request as the lab's page reads it:
`docs/architecture/api/lab-requests.md`, The recorded requests."""

from datetime import datetime

from pydantic import BaseModel, JsonValue

from climb.lab.clock import Clock
from climb.lab.store import CallUsage, LabHistory
from climb.lab.system import Connection, Idle, System, idle
from climb.schema.lab import (
    CallState,
    Expects,
    LabModelCall,
    LabOperation,
    LabRequest,
    OperationState,
    RequestState,
    Tier,
)


class RecordedCall(BaseModel):
    """One call to a model. The page sees it once it was sent on the lab's
    clock, and its outcome once the reply is due. The tokens are none where the
    provider reported none."""

    id: str
    tier: Tier
    model: str
    sent: float
    due: float
    state: CallState
    error: str | None
    input_tokens: int | None
    output_tokens: int | None


class RecordedTexts(BaseModel):
    """All the model was sent, `expects` included. `reply` is what the model
    wrote, cut off or whole, and `real_seconds` how long it took on no clock of
    the lab's."""

    prompt: str
    expects: Expects | None
    reply: str | None
    real_seconds: float | None


class RecordedTrace(BaseModel):
    """One operation. `inputs` holds each value sent to it so far, by its
    parameter. `cut_from` is the output's full size in bytes where a part was
    kept, and `cut_inputs` names the inputs a cut output reached."""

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
    calls: list[RecordedCall]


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
    # the workers the request left out
    idle: list[Idle]


def read(history: LabHistory, record: LabRequest, clock: Clock | None = None) -> RecordedRequest:
    """Each operation is read by its own revision, since a request can outlive
    an edit. The system answered is the one the last operation ran on."""
    ran = history.ran(record)
    held = ran[record.operations[-1].revision_id if record.operations else record.revision_id]
    values = {each.id: each for each in record.values}
    returned = {each.operation_id: each for each in record.values if each.operation_id}
    workers = {each.id: each.worker for each in record.operations}
    now = clock.now if clock is not None else record.ended or record.started
    usages = history.usages(record)
    # an erasure since the request was read leaves none
    made = [each for each in record.model_calls if each.call_id in usages]
    called = [
        (each.operation_id, _called(each, usages[each.call_id], now, record)) for each in made
    ]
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
                calls=[
                    call
                    for operation_id, call in called
                    if call is not None and operation_id == each.id
                ],
            )
        )
    answer = next(
        (values[each.value_id] for each in record.deliveries if not each.operation_id), None
    )
    system = System(
        inputs=[each.id for each in held.inputs],
        workers={each.id: each.code for each in held.workers},
        connections=[Connection(**each.model_dump()) for each in held.connections],
        output=held.output,
        names={each.id: each.name for each in (*held.inputs, *held.workers)},
    )
    return RecordedRequest(
        id=record.id,
        created_at=record.created_at,
        revision=held.revision,
        system=system,
        inputs={each.part_id: each.value for each in record.values if each.part_id is not None},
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
                source=values[each.value_id].part_id
                or workers[values[each.value_id].operation_id or ""],
                worker=None if each.operation_id is None else workers[each.operation_id],
                input=each.input,
                sent=each.sent,
                arrives=each.arrives,
            )
            for each in record.deliveries
        ],
        idle=idle(system, {each.id: each.inputs for each in held.workers}),
    )


def read_texts(
    history: LabHistory, record: LabRequest, call_id: str, clock: Clock | None = None
) -> RecordedTexts | None:
    """None for a call the page does not see."""
    seen = next(
        (
            each
            for trace in read(history, record, clock).traces
            for each in trace.calls
            if each.id == call_id
        ),
        None,
    )
    if seen is None:
        return None
    prompt, reply, elapsed_ms = history.texts(call_id)
    expects: Expects | None = next(
        each.expects for each in record.model_calls if each.call_id == call_id
    )
    if seen.state not in (CallState.ANSWERED, CallState.FAILED):
        return RecordedTexts(prompt=prompt, expects=expects, reply=None, real_seconds=None)
    real_seconds = None if elapsed_ms is None else elapsed_ms / 1000
    return RecordedTexts(prompt=prompt, expects=expects, reply=reply, real_seconds=real_seconds)


def _called(
    call: LabModelCall, usage: CallUsage, now: float, record: LabRequest
) -> RecordedCall | None:
    if call.sent > now:
        return None
    over = record.state is not RequestState.RUNNING
    state = call.state
    if state is CallState.WAITING or call.due > now:
        state = CallState.UNANSWERED if over else CallState.WAITING
    used = usage if over or state is not CallState.WAITING else None
    return RecordedCall(
        id=call.call_id,
        tier=call.tier,
        model=usage.model,
        sent=call.sent,
        due=call.due,
        state=state,
        error=call.error if state is CallState.FAILED else None,
        input_tokens=used and used.input_tokens,
        output_tokens=used and used.output_tokens,
    )


def _took(operation: LabOperation) -> float | None:
    """None where the code did not run to its end."""
    if operation.state not in (OperationState.FINISHED, OperationState.FAILED):
        return None
    assert operation.started is not None and operation.ended is not None
    # rounded: a difference of two sums of floats
    return round(operation.ended - operation.started, 6)

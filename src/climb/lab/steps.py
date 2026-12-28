"""Writes a request as it runs, one transaction a step:
`docs/architecture/api/lab-requests.md`, The recorded requests."""

from datetime import UTC, datetime
from typing import Any

from pydantic import JsonValue
from sqlalchemy import Connection, insert, select, update

from climb.ids import new_id
from climb.lab.flow import Plan, Step
from climb.lab.store import kept, revised
from climb.lab.system import System, WorkerInputs, startable
from climb.lab.table import (
    lab_deliveries,
    lab_operations,
    lab_requests,
    lab_values,
    labs,
)
from climb.schema.lab import OperationState, RequestState
from climb.storage import Database


class AlreadyRecorded(Exception):
    """Another send of the same id was recorded first."""


class Busy(Exception):
    """A request is running in the lab."""


class RequestOver(Exception):
    """The request has ended, or its account was erased."""


class LabSteps:
    def __init__(self, root: Database) -> None:
        self.root = root

    def begin(
        self,
        lab_id: str,
        client_id: str,
        system: System,
        worker_inputs: WorkerInputs,
        inputs: dict[str, JsonValue],
    ) -> tuple[str, Plan]:
        """The request's id and its plan, its inputs already on their way."""
        with self.root.begin() as conn:
            at = locked_clock(conn, lab_id)
            held = select(lab_requests.c.state).where(lab_requests.c.lab_id == lab_id)
            if conn.execute(held.where(lab_requests.c.client_id == client_id)).first():
                raise AlreadyRecorded(client_id)
            if conn.execute(held.where(lab_requests.c.state == RequestState.RUNNING)).first():
                raise Busy(lab_id)
            revision_id = revised(conn, lab_id, system, worker_inputs)
            request_id = new_id()
            conn.execute(
                insert(lab_requests).values(
                    id=request_id, created_at=datetime.now(UTC), lab_id=lab_id,
                    client_id=client_id, revision_id=revision_id,
                    state=RequestState.RUNNING, started=at,
                )
            )  # fmt: skip
            plan = Plan(startable(system, worker_inputs), at)
            _written(conn, request_id, revision_id, plan.begun(inputs))
        return request_id, plan

    def step(self, request_id: str, step: Step) -> None:
        with self.root.begin() as conn:
            lab_id, revision_id = running(conn, request_id)
            _written(conn, request_id, revision_id, step)
            conn.execute(update(labs).where(labs.c.id == lab_id).values(clock=step.at))

    def end(self, request_id: str, state: RequestState, at: float | None = None) -> None:
        """Ends the request, and each operation still open with it. With no time
        given, at the last step recorded."""
        # a failure ends the request, and cancels what had not run yet
        left = {
            RequestState.INTERRUPTED: OperationState.INTERRUPTED,
        }.get(state, OperationState.CANCELLED)
        with self.root.begin() as conn:
            lab_id, _ = running(conn, request_id)
            clock = select(labs.c.clock).where(labs.c.id == lab_id)
            ended = max(conn.execute(clock).scalar_one(), at or 0.0)
            conn.execute(
                update(lab_operations)
                .where(lab_operations.c.request_id == request_id, lab_operations.c.ended.is_(None))
                .values(state=left, ended=ended)
            )
            conn.execute(
                update(lab_requests)
                .where(lab_requests.c.id == request_id)
                .values(state=state, ended=ended)
            )
            conn.execute(update(labs).where(labs.c.id == lab_id).values(clock=ended))


def locked_clock(conn: Connection, lab_id: str) -> float:
    """The lab's clock. The lock comes first in every write here and in an
    erasure, so neither meets the other halfway."""
    clock = conn.execute(select(labs.c.clock).where(labs.c.id == lab_id).with_for_update()).scalar()
    if clock is None:
        raise RequestOver(lab_id)
    return clock


def running(conn: Connection, request_id: str) -> tuple[str, str]:
    """The lab and the revision of a request that has not ended."""
    named = select(lab_requests.c.lab_id, lab_requests.c.revision_id).where(
        lab_requests.c.id == request_id, lab_requests.c.state == RequestState.RUNNING
    )
    if (found := conn.execute(named).first()) is None:
        raise RequestOver(request_id)
    locked_clock(conn, found.lab_id)
    if conn.execute(named).first() is None:
        raise RequestOver(request_id)
    return found.lab_id, found.revision_id


def _written(conn: Connection, request_id: str, revision_id: str, step: Step) -> None:
    if step.ended is not None:
        failed = step.error is not None
        done: dict[str, Any] = {
            "state": OperationState.FAILED if failed else OperationState.FINISHED,
            "ended": step.at,
            # a text column refuses a null character
            "error": step.error.replace("\0", "\\0") if step.error is not None else None,
        }
        conn.execute(update(lab_operations).where(lab_operations.c.id == step.ended).values(done))
    if step.started is not None:
        conn.execute(
            update(lab_operations)
            .where(lab_operations.c.id == step.started)
            .values(state=OperationState.WORKING, started=step.at)
        )
    if step.operations:
        # present where an earlier value is already on its way to it
        held = set(
            conn.execute(
                select(lab_operations.c.id).where(lab_operations.c.request_id == request_id)
            ).scalars()
        )
        new = [
            {
                "id": operation_id,
                "request_id": request_id,
                "revision_id": revision_id,
                "worker": worker,
                "state": OperationState.RECEIVING,
            }
            for operation_id, worker in step.operations.items()
            if operation_id not in held
        ]
        if new:
            conn.execute(insert(lab_operations), new)
    for each in step.values:
        # an input is never cut: the lab opens on it again
        value, cut_from = (each.value, None) if each.part_id is not None else kept(each.value)
        conn.execute(
            insert(lab_values).values(
                id=each.id, request_id=request_id, operation_id=each.operation_id,
                part_id=each.part_id, value=value, cut_from=cut_from,
            )
        )  # fmt: skip
    if step.deliveries:
        conn.execute(
            insert(lab_deliveries),
            [
                {
                    "id": new_id(),
                    "value_id": each.value_id,
                    "operation_id": each.operation_id,
                    "input": each.input,
                    "sent": each.sent,
                    "arrives": each.arrives,
                }
                for each in step.deliveries
            ],
        )

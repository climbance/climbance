"""The requests a lab answered, recorded and read back:
`docs/architecture/api/lab.md`, The recorded requests."""

import json
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, JsonValue
from sqlalchemy import Column, ColumnElement, Connection, Select, Table, null, select
from sqlalchemy.dialects.postgresql import insert

from climb.ids import new_id
from climb.lab.system import System, SystemRun
from climb.lab.table import (
    lab_operations,
    lab_requests,
    lab_revision_connections,
    lab_revision_workers,
    lab_revisions,
    labs,
)
from climb.schema.lab import LabRequest, LabRevision
from climb.storage import Database, among

OUTPUT_KEPT = 64 << 10


class AlreadyRecorded(Exception):
    """Another send of the same id was recorded first."""


class WorkerRevision(BaseModel):
    """One code a worker had in the lab's revisions, and when it first did."""

    number: int
    code: str
    created_at: datetime


class LabHistory:
    """Append-only: a revision and a request are each written once, whole."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def append(
        self, lab_id: str, client_id: str, system: System, inputs: dict[str, Any], run: SystemRun
    ) -> LabRequest:
        with self.root.begin() as conn:
            revision_id = revised(conn, lab_id, system)
            request_id = new_id()
            added = conn.execute(
                insert(lab_requests)
                .values(
                    id=request_id, created_at=datetime.now(UTC), lab_id=lab_id,
                    client_id=client_id, revision_id=revision_id, inputs=inputs,
                )
                .on_conflict_do_nothing(index_elements=["lab_id", "client_id"])
                .returning(lab_requests.c.id)
            )  # fmt: skip
            if added.scalar() is None:
                raise AlreadyRecorded(client_id)
            # a statement each: an SQL null cannot join a batch of values
            for position, trace in enumerate(run.traces):
                output, cut_from = kept(trace.output)
                failed = trace.error is not None
                operation: dict[str, Any] = {
                    "request_id": request_id,
                    "position": position,
                    "revision_id": revision_id,
                    "worker": trace.worker,
                    "output": null() if failed else output,
                    "cut_from": None if failed else cut_from,
                    # a text column refuses a null character
                    "error": trace.error.replace("\0", "\\0") if trace.error else trace.error,
                    "simulated_seconds": trace.simulated_seconds,
                }
                conn.execute(insert(lab_operations).values(operation))
            (recorded,) = _requests(conn, lab_requests.c.id == request_id)
        return recorded

    def sent(self, lab_id: str, client_id: str) -> LabRequest | None:
        return self._one(lab_requests.c.lab_id == lab_id, lab_requests.c.client_id == client_id)

    def latest(self, lab_id: str) -> LabRequest | None:
        newest = (
            select(lab_requests.c.id)
            .where(lab_requests.c.lab_id == lab_id)
            .order_by(lab_requests.c.appended.desc())
            .limit(1)
            .scalar_subquery()
        )
        return self._one(lab_requests.c.id == newest)

    def requests(self, user_id: str) -> list[LabRequest]:
        with self.root.connect() as conn:
            return _requests(conn, lab_requests.c.lab_id.in_(owned_labs(user_id)))

    def revisions(self, user_id: str) -> list[LabRevision]:
        with self.root.connect() as conn:
            return _revisions(conn, lab_revisions.c.lab_id.in_(owned_labs(user_id)))

    def codes(self, lab_id: str, worker: str) -> list[WorkerRevision]:
        """Each different code the worker was recorded with, oldest first."""
        query = (
            select(lab_revision_workers.c.code, lab_revisions.c.created_at)
            .join(lab_revisions, lab_revisions.c.id == lab_revision_workers.c.revision_id)
            .where(lab_revisions.c.lab_id == lab_id, lab_revision_workers.c.name == worker)
            .order_by(lab_revisions.c.appended)
        )
        with self.root.connect() as conn:
            first: dict[str, datetime] = {}
            for code, created_at in conn.execute(query):
                first.setdefault(code, created_at)
        return [
            WorkerRevision(number=number, code=code, created_at=created_at)
            for number, (code, created_at) in enumerate(first.items(), 1)
        ]

    def ran(self, request: LabRequest) -> dict[str, LabRevision]:
        """Each revision the request's operations ran on, by its id."""
        named = {request.revision_id, *(each.revision_id for each in request.operations)}
        with self.root.connect() as conn:
            return {each.id: each for each in _revisions(conn, among(lab_revisions.c.id, named))}

    def _one(self, *where: ColumnElement[bool]) -> LabRequest | None:
        with self.root.connect() as conn:
            return next(iter(_requests(conn, *where)), None)


def owned_labs(user_id: str) -> Select[tuple[str]]:
    return select(labs.c.id).where(labs.c.user_id == user_id)


def kept(output: JsonValue) -> tuple[JsonValue, int | None]:
    """The output as recorded, and its full size where only a part is. A part
    is text, since half a list is no JSON."""
    written = output if isinstance(output, str) else json.dumps(output, ensure_ascii=False)
    size = len(encoded := written.encode())
    if size <= OUTPUT_KEPT:
        return output, None
    return encoded[:OUTPUT_KEPT].decode(errors="ignore"), size


def revised(conn: Connection, lab_id: str, system: System) -> str:
    """The id of the system's revision, stored where the lab had none."""
    named = (lab_revisions.c.lab_id == lab_id) & (lab_revisions.c.revision == system.revision)
    held = select(lab_revisions.c.id).where(named)
    if (found := conn.execute(held).scalar()) is not None:
        return found
    minted = new_id()
    added = conn.execute(
        insert(lab_revisions)
        .values(
            id=minted, created_at=datetime.now(UTC), lab_id=lab_id, revision=system.revision,
            inputs=system.inputs, output=system.output,
        )
        .on_conflict_do_nothing(index_elements=["lab_id", "revision"])
        .returning(lab_revisions.c.id)
    )  # fmt: skip
    if added.scalar() is None:
        return conn.execute(held).scalar_one()
    conn.execute(
        insert(lab_revision_workers),
        [
            {"revision_id": minted, "position": position, "name": name, "code": code}
            for position, (name, code) in enumerate(system.workers.items())
        ],
    )
    if system.connections:
        conn.execute(
            insert(lab_revision_connections),
            [
                {"revision_id": minted, "position": position, **each.model_dump()}
                for position, each in enumerate(system.connections)
            ],
        )
    return minted


def _requests(conn: Connection, *where: ColumnElement[bool]) -> list[LabRequest]:
    rows = _rows(conn, select(lab_requests).where(*where).order_by(lab_requests.c.appended))
    operations = _children(conn, lab_operations, lab_operations.c.request_id, rows)
    return [LabRequest.model_validate({**row, "operations": operations[row["id"]]}) for row in rows]


def _revisions(conn: Connection, *where: ColumnElement[bool]) -> list[LabRevision]:
    rows = _rows(conn, select(lab_revisions).where(*where).order_by(lab_revisions.c.appended))
    workers = _children(conn, lab_revision_workers, lab_revision_workers.c.revision_id, rows)
    connections = _children(
        conn, lab_revision_connections, lab_revision_connections.c.revision_id, rows
    )
    return [
        LabRevision.model_validate(
            {**row, "workers": workers[row["id"]], "connections": connections[row["id"]]}
        )
        for row in rows
    ]


def _children(
    conn: Connection, table: Table, parent: Column[Any], rows: Sequence[dict[str, Any]]
) -> dict[str, list[dict[str, Any]]]:
    held: dict[str, list[dict[str, Any]]] = {row["id"]: [] for row in rows}
    query = select(table).where(among(parent, held)).order_by(table.c.position)
    for child in _rows(conn, query):
        held[child[parent.name]].append(child)
    return held


def _rows(conn: Connection, query: Select[Any]) -> list[dict[str, Any]]:
    return [dict(row) for row in conn.execute(query).mappings()]

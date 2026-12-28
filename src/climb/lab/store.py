"""A lab's revisions, and its recorded requests read back:
`docs/architecture/api/lab-requests.md`, The recorded requests."""

import json
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, JsonValue
from sqlalchemy import (
    Column,
    ColumnElement,
    Connection,
    Select,
    Table,
    func,
    select,
    text,
    tuple_,
)
from sqlalchemy.dialects.postgresql import insert

from climb.calls.table import calls
from climb.ids import new_id
from climb.lab.system import System
from climb.lab.table import (
    lab_deliveries,
    lab_model_calls,
    lab_operations,
    lab_requests,
    lab_revision_connections,
    lab_revision_parts,
    lab_revision_workers,
    lab_revisions,
    lab_values,
    lab_worker_revision_inputs,
    lab_worker_revisions,
    labs,
)
from climb.schema.lab import (
    CopiedFrom,
    LabRequest,
    LabRevision,
    LabWorkerRevision,
    PartKind,
    WorkerInput,
)
from climb.storage import Database, among

OUTPUT_KEPT = 64 << 10


class CallUsage(BaseModel):
    model: str
    input_tokens: int | None
    output_tokens: int | None


USAGE = [calls.c.id, *(calls.c[name] for name in CallUsage.model_fields)]


class LabHistory:
    def __init__(self, root: Database) -> None:
        self.root = root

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

    def request(self, lab_id: str, request_id: str) -> LabRequest | None:
        return self._one(lab_requests.c.lab_id == lab_id, lab_requests.c.id == request_id)

    def requests(self, user_id: str) -> list[LabRequest]:
        with self.root.connect() as conn:
            return _requests(conn, lab_requests.c.lab_id.in_(owned_labs(user_id)))

    def revisions(self, user_id: str) -> list[LabRevision]:
        with self.root.connect() as conn:
            return _revisions(conn, lab_revisions.c.lab_id.in_(owned_labs(user_id)))

    def revision(self, revision_id: str) -> LabRevision:
        with self.root.connect() as conn:
            return _revisions(conn, lab_revisions.c.id == revision_id)[0]

    def worker_revisions(self, user_id: str) -> list[LabWorkerRevision]:
        with self.root.connect() as conn:
            return worker_revisions(conn, lab_worker_revisions.c.lab_id.in_(owned_labs(user_id)))

    def codes(self, lab_id: str, worker: str) -> list[LabWorkerRevision]:
        """Each revision of the worker, oldest first."""
        of = lab_worker_revisions.c
        with self.root.connect() as conn:
            return worker_revisions(conn, (of.lab_id == lab_id) & (of.worker == worker))

    def ran(self, request: LabRequest) -> dict[str, LabRevision]:
        """Each revision the request's operations ran on, by its id."""
        named = {request.revision_id, *(each.revision_id for each in request.operations)}
        with self.root.connect() as conn:
            return {each.id: each for each in _revisions(conn, among(lab_revisions.c.id, named))}

    def usages(self, request: LabRequest) -> dict[str, CallUsage]:
        """What the log holds of each call but its texts, by the call's id."""
        named = {each.call_id for each in request.model_calls}
        if not named:
            return {}
        with self.root.connect() as conn:
            rows = _rows(conn, select(*USAGE).where(among(calls.c.id, named)))
        return {row["id"]: CallUsage.model_validate(row) for row in rows}

    def texts(self, call_id: str) -> tuple[str, str | None, int | None]:
        """A call's prompt, its reply and its real milliseconds, where it has
        them."""
        with self.root.connect() as conn:
            query = select(calls.c.prompt, calls.c.response, calls.c.elapsed_ms)
            prompt, response, elapsed = conn.execute(query.where(calls.c.id == call_id)).one()
        return prompt, response, elapsed

    def _one(self, *where: ColumnElement[bool]) -> LabRequest | None:
        # one snapshot: a running request is written between two queries
        with self.root.begin() as conn:
            conn.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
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


def recorded(
    conn: Connection,
    lab_id: str,
    worker: str,
    code: str,
    inputs: Sequence[WorkerInput],
    copied: CopiedFrom | None = None,
) -> int:
    """The worker's revision with this code, stored where it had none. The
    caller holds the lab or the worker, so no other writes one meanwhile."""
    held = _coded(conn, lab_id, {worker: code})
    if worker in held:
        return held[worker]
    of = lab_worker_revisions.c
    last = select(func.max(of.revision)).where(of.lab_id == lab_id, of.worker == worker)
    revision = (conn.scalar(last) or 0) + 1
    made_from = {"copied_from": copied.worker, "copied_revision": copied.revision} if copied else {}
    conn.execute(
        insert(lab_worker_revisions).values(
            lab_id=lab_id,
            worker=worker,
            revision=revision,
            created_at=datetime.now(UTC),
            code=code,
            **made_from,
        )
    )
    named = {"lab_id": lab_id, "worker": worker, "worker_revision": revision}
    rows = [named | {"position": at} | each.model_dump() for at, each in enumerate(inputs)]
    if rows:
        conn.execute(insert(lab_worker_revision_inputs), rows)
    return revision


def _coded(conn: Connection, lab_id: str, codes: dict[str, str]) -> dict[str, int]:
    """The revision of each worker that has this code."""
    of = lab_worker_revisions.c
    held = select(of.worker, of.revision).where(
        of.lab_id == lab_id, tuple_(of.worker, of.code).in_(list(codes.items()))
    )
    return {worker: revision for worker, revision in conn.execute(held)}


def worker_revisions(conn: Connection, which: ColumnElement[bool]) -> list[LabWorkerRevision]:
    """`which` chooses among `lab_worker_revisions`."""
    of, given = lab_worker_revisions.c, lab_worker_revision_inputs
    joined = (
        (given.c.lab_id == of.lab_id)
        & (given.c.worker == of.worker)
        & (given.c.worker_revision == of.revision)
    )
    asked = select(given).join(lab_worker_revisions, joined).where(which)
    inputs: dict[tuple[str, str, int], list[dict[str, Any]]] = {}
    for row in _rows(conn, asked.order_by(given.c.position)):
        named = row["lab_id"], row["worker"], row["worker_revision"]
        inputs.setdefault(named, []).append(row)
    return [
        LabWorkerRevision.model_validate(
            {
                **row,
                "inputs": inputs.get((row["lab_id"], row["worker"], row["revision"]), []),
                "copied": row["copied_from"]
                and {"worker": row["copied_from"], "revision": row["copied_revision"]},
            }
        )
        for row in _rows(conn, select(lab_worker_revisions).where(which).order_by(of.appended))
    ]


def among_revisions(named: Select[Any, Any, Any]) -> ColumnElement[bool]:
    """`named` selects the lab, the worker and the revision."""
    of = lab_worker_revisions.c
    return tuple_(of.lab_id, of.worker, of.revision).in_(named)


def coded(held: LabWorkerRevision) -> dict[str, Any]:
    """What a worker of the revision is read with."""
    return {"worker_revision": held.revision, "code": held.code, "inputs": held.inputs}


def revised(conn: Connection, lab_id: str, system: System) -> str:
    """The id of the system's revision, stored where the lab had none. The code
    of each worker is one it had applied."""
    named = (lab_revisions.c.lab_id == lab_id) & (lab_revisions.c.revision == system.revision)
    held = select(lab_revisions.c.id).where(named)
    if (found := conn.execute(held).scalar()) is not None:
        return found
    minted = new_id()
    added = conn.execute(
        insert(lab_revisions)
        .values(
            id=minted, created_at=datetime.now(UTC), lab_id=lab_id, revision=system.revision,
            output=system.output,
        )
        .on_conflict_do_nothing(index_elements=["lab_id", "revision"])
        .returning(lab_revisions.c.id)
    )  # fmt: skip
    if added.scalar() is None:
        return conn.execute(held).scalar_one()
    connections = [each.model_dump() for each in system.connections]
    held_at = _coded(conn, lab_id, system.workers)
    for table, rows in (
        (lab_revision_parts, parts_of(system)),
        (
            lab_revision_workers,
            [
                {"id": part, "lab_id": lab_id, "worker_revision": held_at[part]}
                for part in system.workers
            ],
        ),
        (lab_revision_connections, [{"position": at, **row} for at, row in enumerate(connections)]),
    ):
        if rows:
            conn.execute(insert(table), [{"revision_id": minted, **row} for row in rows])
    return minted


def parts_of(system: System) -> list[dict[str, Any]]:
    """The row of each part, in the system's order."""
    kinds = [
        *((each, PartKind.INPUT) for each in system.inputs),
        *((each, PartKind.WORKER) for each in system.workers),
    ]
    return [
        {"id": part, "kind": kind, "name": system.name_of(part), "position": position}
        for position, (part, kind) in enumerate(kinds)
    ]


def _requests(conn: Connection, *where: ColumnElement[bool]) -> list[LabRequest]:
    rows = _rows(conn, select(lab_requests).where(*where).order_by(lab_requests.c.appended))
    operations = _children(conn, lab_operations, lab_operations.c.request_id, rows)
    values = _children(conn, lab_values, lab_values.c.request_id, rows)
    sent = _children(
        conn,
        lab_deliveries,
        lab_deliveries.c.value_id,
        [one for held in values.values() for one in held],
    )
    called = _children(
        conn,
        lab_model_calls,
        lab_model_calls.c.operation_id,
        [one for held in operations.values() for one in held],
    )
    return [
        LabRequest.model_validate(
            {
                **row,
                "operations": operations[row["id"]],
                "values": values[row["id"]],
                "deliveries": [each for value in values[row["id"]] for each in sent[value["id"]]],
                "model_calls": [
                    each for one in operations[row["id"]] for each in called[one["id"]]
                ],
            }
        )
        for row in rows
    ]


def _revisions(conn: Connection, *where: ColumnElement[bool]) -> list[LabRevision]:
    rows = _rows(conn, select(lab_revisions).where(*where).order_by(lab_revisions.c.appended))
    parts = _children(conn, lab_revision_parts, lab_revision_parts.c.revision_id, rows)
    ran = lab_revision_workers.c
    named = among(ran.revision_id, parts)
    query = select(ran.lab_id, ran.id, ran.worker_revision).where(named)
    codes = {
        (each.lab_id, each.worker, each.revision): each
        for each in worker_revisions(conn, among_revisions(query))
    }
    workers = {
        (each["revision_id"], each["id"]): codes[
            each["lab_id"], each["id"], each["worker_revision"]
        ]
        for each in _rows(conn, select(lab_revision_workers).where(named))
    }
    connections = _children(
        conn, lab_revision_connections, lab_revision_connections.c.revision_id, rows
    )
    return [
        LabRevision.model_validate(
            {
                **row,
                "inputs": [each for each in parts[row["id"]] if each["kind"] is PartKind.INPUT],
                "workers": [
                    each | coded(workers[row["id"], each["id"]])
                    for each in parts[row["id"]]
                    if each["kind"] is PartKind.WORKER
                ],
                "connections": connections[row["id"]],
            }
        )
        for row in rows
    ]


def _children(
    conn: Connection, table: Table, parent: Column[Any], rows: Sequence[dict[str, Any]]
) -> dict[str, list[dict[str, Any]]]:
    held: dict[str, list[dict[str, Any]]] = {row["id"]: [] for row in rows}
    query = (
        select(table)
        .where(among(parent, held))
        .order_by(table.c.position if "position" in table.c else table.c.appended)
    )
    for child in _rows(conn, query):
        held[child[parent.name]].append(child)
    return held


def _rows(conn: Connection, query: Select[Any]) -> list[dict[str, Any]]:
    return [dict(row) for row in conn.execute(query).mappings()]

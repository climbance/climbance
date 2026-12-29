"""A user's labs, edited in place: `docs/architecture/api/lab.md`, A user's
labs."""

import json
import keyword
import unicodedata
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, JsonValue
from sqlalchemy import (
    Column,
    ColumnElement,
    Connection,
    Table,
    func,
    insert,
    select,
    text,
    update,
)

from climb.ids import new_id
from climb.lab.scenario import ListedLab, Scenario, Scenarios
from climb.lab.store import (
    among_revisions,
    coded,
    owned_labs,
    parts_of,
    recorded,
    revised,
    worker_revisions,
)
from climb.lab.system import Connection as SystemConnection
from climb.lab.system import InvalidSystem, System, WorkerInputs, startable
from climb.lab.table import (
    lab_checks,
    lab_connections,
    lab_inputs,
    lab_parts,
    lab_requests,
    lab_workers,
    labs,
)
from climb.schema.lab import (
    CheckState,
    CopiedFrom,
    EditedWorker,
    InputKind,
    Lab,
    LabConnection,
    LabPlaces,
    LabRevision,
    PartKind,
    WorkerInput,
)
from climb.storage import Database

# as `climb.lab.system.Name`
NAME_CHARS = 64
TAKEN = "The lab already has a part called {}."


class Moved(Exception):
    """A part changed since the version the page holds."""


class LabMissing(Exception):
    """The user has no such lab, or the lab no such part."""


class NameRefused(ValueError):
    """The name is not one a part can have, or another part has it."""


class Versions(BaseModel):
    """The lab as a page shows it: the revision of each worker and the version
    of each input, by the part's id, and the connections."""

    model_config = ConfigDict(extra="forbid")

    workers: dict[str, int] = Field(max_length=32)
    inputs: dict[str, int] = Field(max_length=32)
    # what the page calls each part
    names: dict[str, str] = Field(max_length=64)
    connections: list[LabConnection] = Field(max_length=1024)
    # the worker whose output is the answer
    output: str | None


class LabStore:
    def __init__(self, root: Database) -> None:
        self.root = root

    def created(self, user_id: str, scenario: Scenario | None, client_id: str) -> Lab | None:
        """A new lab, or the one this `client_id` created before. None where
        there is neither."""
        with self.root.begin() as conn:
            _one_at_a_time(conn, user_id)
            before = select(labs.c.id).where(
                labs.c.user_id == user_id, labs.c.client_id == client_id
            )
            lab_id = conn.scalar(before)
            if lab_id is None and scenario is not None:
                lab_id = _copied(conn, user_id, scenario, client_id)
        return None if lab_id is None else self.get(user_id, lab_id)

    def listed(self, user_id: str, scenarios: Scenarios) -> list[ListedLab]:
        """The latest used first."""
        return [
            ListedLab(
                id=lab_id,
                created_at=created_at,
                used_at=used_at,
                finished=finished,
                scenario=scenarios.get(scenario),
            )
            for lab_id, created_at, scenario, used_at, finished in self._used(user_id)
        ]

    def _used(self, user_id: str) -> list[tuple[str, datetime, str, datetime, bool]]:
        sent = (
            select(func.max(lab_requests.c.created_at))
            .where(lab_requests.c.lab_id == labs.c.id)
            .scalar_subquery()
        )
        passed = select(lab_checks.c.lab_id).where(lab_checks.c.state == CheckState.PASSED)
        # of the two, the one that is not null where no request was sent
        used = func.greatest(labs.c.created_at, sent).label("used_at")
        query = (
            select(labs.c.id, labs.c.created_at, labs.c.scenario, used, labs.c.id.in_(passed))
            .where(labs.c.user_id == user_id)
            .order_by(used.desc(), labs.c.id)
        )
        with self.root.connect() as conn:
            return [(row[0], row[1], row[2], row[3], row[4]) for row in conn.execute(query)]

    def get(self, user_id: str, lab_id: str) -> Lab:
        """Raises `LabMissing` for another user's lab too."""
        # one snapshot: an edit can commit between two of the queries
        with self.root.begin() as conn:
            conn.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
            found = self.read(conn, (labs.c.user_id == user_id) & (labs.c.id == lab_id))
        if not found:
            raise LabMissing(lab_id)
        return found[0]

    def all(self, user_id: str) -> list[Lab]:
        with self.root.connect() as conn:
            return self.read(conn, labs.c.user_id == user_id)

    def read(self, conn: Connection, which: ColumnElement[bool]) -> list[Lab]:
        query = select(labs).where(which).order_by(labs.c.created_at)
        return [
            Lab.model_validate(
                {
                    **row,
                    "workers": _workers(conn, row["id"]),
                    "inputs": _parts(conn, lab_inputs, row["id"]),
                    "connections": _connections(conn, row["id"]),
                    "places": _places(conn, row["id"]),
                }
            )
            for row in conn.execute(query).mappings().all()
        ]

    def worker(self, user_id: str, lab_id: str, part_id: str) -> EditedWorker:
        for each in self.get(user_id, lab_id).workers:
            if each.id == part_id:
                return each
        raise LabMissing(part_id)

    def save_draft(self, user_id: str, lab_id: str, part_id: str, draft: str, version: int) -> int:
        saved = lab_workers.c.draft, lab_workers.c.draft_version
        with self.root.begin() as conn:
            return _saved(conn, user_id, lab_id, *saved, part_id, draft, version)

    def save_input(self, user_id: str, lab_id: str, part_id: str, text: str, version: int) -> int:
        saved = lab_inputs.c.text, lab_inputs.c.version
        with self.root.begin() as conn:
            return _saved(conn, user_id, lab_id, *saved, part_id, text, version)

    def apply_code(
        self,
        user_id: str,
        lab_id: str,
        part_id: str,
        code: str,
        inputs: Sequence[WorkerInput],
        replaced: int,
    ) -> None:
        """`inputs` are those of `code`, and `replaced` is the revision whose
        place it takes."""
        part = (lab_workers.c.lab_id == lab_id) & (lab_workers.c.id == part_id)
        with self.root.begin() as conn:
            locked(conn, user_id, lab_id)
            held = conn.scalar(select(lab_workers.c.worker_revision).where(part))
            if held is None:
                raise LabMissing(part_id)
            revision = recorded(conn, lab_id, part_id, code, inputs)
            # unless another device applied the same code
            if held not in (replaced, revision):
                raise Moved(part_id)
            conn.execute(update(lab_workers).where(part).values(worker_revision=revision))

    def rename(self, user_id: str, lab_id: str, part_id: str, name: str) -> str:
        """The worker's name as stored. The last rename of a worker stands."""
        name = named(name)
        with self.root.begin() as conn:
            # locked: of two parts given one name at once, one is refused
            locked(conn, user_id, lab_id)
            held = select(lab_parts.c.id, lab_parts.c.kind, lab_parts.c.name)
            parts = conn.execute(held.where(_standing(lab_id))).all()
            if (part_id, PartKind.WORKER) not in {(each.id, each.kind) for each in parts}:
                raise LabMissing(part_id)
            if any(each.name == name and each.id != part_id for each in parts):
                raise NameRefused(TAKEN.format(name))
            part = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == part_id)
            conn.execute(update(lab_parts).where(part).values(name=name))
        return name

    def save_places(
        self, user_id: str, lab_id: str, places: LabPlaces, *, unplaced_only: bool
    ) -> LabPlaces:
        """The places the lab then holds. `unplaced_only` leaves each part that
        has a place where it stands."""
        with self.root.begin() as conn:
            # locked, so of two pages placing a new lab the first one does
            locked(conn, user_id, lab_id)
            known = set(conn.scalars(select(lab_parts.c.id).where(_standing(lab_id))))
            if unknown := places.parts.keys() - known:
                raise LabMissing(min(unknown))
            for part_id, place in places.parts.items():
                part = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == part_id)
                if unplaced_only:
                    part &= lab_parts.c.x.is_(None)
                conn.execute(update(lab_parts).where(part).values(x=place.x, y=place.y))
            if places.answer:
                lab = labs.c.id == lab_id
                if unplaced_only:
                    lab &= labs.c.answer_x.is_(None)
                stands = {"answer_x": places.answer.x, "answer_y": places.answer.y}
                conn.execute(update(labs).where(lab).values(stands))
            return _places(conn, lab_id)


def locked(conn: Connection, user_id: str, lab_id: str) -> None:
    """Holds the user's lab until the transaction ends."""
    owned = owned_labs(user_id).where(labs.c.id == lab_id).with_for_update()
    if conn.execute(owned).first() is None:
        raise LabMissing(lab_id)


def _standing(lab_id: str) -> ColumnElement[bool]:
    """The lab's parts, without the removed ones."""
    return (lab_parts.c.lab_id == lab_id) & ~lab_parts.c.removed


def named(name: str) -> str:
    """The name as Python reads it."""
    name = unicodedata.normalize("NFKC", name.strip())
    if len(name) > NAME_CHARS:
        raise NameRefused(f"A name has at most {NAME_CHARS} characters.")
    if not name.isidentifier():
        raise NameRefused(
            "A name uses letters, digits and underscores, and cannot start with a digit."
        )
    if keyword.iskeyword(name):
        raise NameRefused(f"{name} is a word of Python itself.")
    return name


def _ordered(connections: Sequence[LabConnection]) -> list[LabConnection]:
    return sorted(connections, key=lambda each: (each.worker, each.input, each.source))


def system_of(lab: Lab, versions: Versions) -> System:
    """The system a request runs, where the page shows the lab as it is."""
    now = Versions(
        workers={each.id: each.worker_revision for each in lab.workers},
        inputs={each.id: each.version for each in lab.inputs},
        names={each.id: each.name for each in (*lab.inputs, *lab.workers)},
        connections=_ordered(lab.connections),
        output=lab.output,
    )
    shown = versions.model_copy(update={"connections": _ordered(versions.connections)})
    if now != shown:
        raise Moved("the lab")
    return system_now(lab)


def system_now(lab: Lab | LabRevision) -> System:
    """The system as the lab holds it, or as a revision kept it."""
    return System(
        inputs=[each.id for each in lab.inputs],
        workers={each.id: each.code for each in lab.workers},
        connections=[SystemConnection(**each.model_dump()) for each in lab.connections],
        output=lab.output,
        names={each.id: each.name for each in (*lab.inputs, *lab.workers)},
    )


def runs(lab: Lab | LabRevision) -> tuple[object, ...]:
    """What a request runs, to compare with another system's. The names of the
    parts change nothing."""
    ran = startable(system_now(lab), {each.id: each.inputs for each in lab.workers})
    lines = {(each.worker, each.input, each.source) for each in ran.connections}
    return ran.workers, lines, ran.output


def values_of(lab: Lab) -> dict[str, JsonValue]:
    """Each input's value, read from its text."""
    values: dict[str, JsonValue] = {}
    for each in lab.inputs:
        try:
            values[each.id] = each.text if each.kind is InputKind.TEXT else json.loads(each.text)
        except ValueError:
            raise InvalidSystem(f"The input {each.name} is not JSON.") from None
    return values


def _saved(
    conn: Connection,
    user_id: str,
    lab_id: str,
    column: Column[Any],
    counted: Column[Any],
    part_id: str,
    text: str,
    version: int,
) -> int:
    """The new version, which `counted` holds. A save repeated after its answer
    was lost finds its own text, and changes nothing."""
    table = column.table
    lab = owned_labs(user_id).where(labs.c.id == lab_id).scalar_subquery()
    part = (table.c.lab_id == lab) & (table.c.id == part_id)
    row = conn.execute(select(counted, column).where(part).with_for_update()).first()
    if row is None:
        raise LabMissing(part_id)
    if row[1] == text:
        return row[0]
    if row[0] != version:
        raise Moved(part_id)
    conn.execute(update(table).where(part).values({column: text, counted: version + 1}))
    return version + 1


def _one_at_a_time(conn: Connection, user_id: str) -> None:
    # a create sent twice at once would make two labs
    conn.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"lab.{user_id}"))))


def _copied(
    conn: Connection, user_id: str, scenario: Scenario, client_id: str | None = None
) -> str:
    system = scenario.system.copied()
    lab_id = new_id()
    conn.execute(
        insert(labs).values(
            id=lab_id,
            created_at=datetime.now(UTC),
            user_id=user_id,
            scenario=scenario.id,
            client_id=client_id,
            output=system.output,
        )
    )
    samples = {each: scenario.inputs[system.name_of(each)] for each in system.inputs}
    takes = {each: scenario.worker_inputs[system.name_of(each)] for each in system.workers}
    filled(conn, lab_id, system, samples, takes)
    revised(conn, lab_id, system)
    return lab_id


def filled(
    conn: Connection,
    lab_id: str,
    system: System,
    inputs: Mapping[str, JsonValue],
    worker_inputs: WorkerInputs,
) -> None:
    """Each part of the system, stored in a lab that has none."""
    connections = [each.model_dump() for each in system.connections]
    if parts := parts_of(system):
        conn.execute(insert(lab_parts), [{"lab_id": lab_id, **row} for row in parts])
    for part, code in system.workers.items():
        add_worker(conn, lab_id, part, code, worker_inputs[part])
    samples = [{"id": part, "version": 1, **_typed(inputs[part])} for part in system.inputs]
    for table, rows in (
        (lab_inputs, samples),
        (lab_connections, [{"position": at, **each} for at, each in enumerate(connections)]),
    ):
        if rows:
            conn.execute(insert(table), [{"lab_id": lab_id, **row} for row in rows])


def add_worker(
    conn: Connection,
    lab_id: str,
    part_id: str,
    code: str,
    inputs: Sequence[WorkerInput],
    *,
    draft: str | None = None,
    copied: CopiedFrom | None = None,
) -> None:
    """The worker of a stored part, its draft the same code unless given."""
    revision = recorded(conn, lab_id, part_id, code, inputs, copied)
    draft = code if draft is None else draft
    conn.execute(
        insert(lab_workers).values(
            lab_id=lab_id, id=part_id, worker_revision=revision, draft=draft, draft_version=1
        )
    )


def _typed(sample: JsonValue) -> dict[str, str]:
    if isinstance(sample, str):
        return {"kind": InputKind.TEXT, "text": sample}
    return {"kind": InputKind.JSON, "text": json.dumps(sample, indent=2, ensure_ascii=False)}


def _parts(conn: Connection, table: Table, lab_id: str) -> list[dict[str, Any]]:
    """The rows of one kind of part, each with its name."""
    query = (
        select(table, lab_parts.c.name)
        .join(lab_parts, (lab_parts.c.lab_id == table.c.lab_id) & (lab_parts.c.id == table.c.id))
        .where(_standing(lab_id))
        .order_by(lab_parts.c.position)
    )
    return [dict(row) for row in conn.execute(query).mappings()]


def _workers(conn: Connection, lab_id: str) -> list[dict[str, Any]]:
    of = lab_workers.c
    named = select(of.lab_id, of.id, of.worker_revision).where(of.lab_id == lab_id)
    held = {each.worker: each for each in worker_revisions(conn, among_revisions(named))}
    return [each | coded(held[each["id"]]) for each in _parts(conn, lab_workers, lab_id)]


def _places(conn: Connection, lab_id: str) -> LabPlaces:
    placed = select(lab_parts.c.id, lab_parts.c.x, lab_parts.c.y).where(
        _standing(lab_id), lab_parts.c.x.is_not(None)
    )
    answer = select(labs.c.answer_x, labs.c.answer_y).where(labs.c.id == lab_id)
    x, y = conn.execute(answer).one()
    return LabPlaces.model_validate(
        {
            "parts": {part_id: {"x": x, "y": y} for part_id, x, y in conn.execute(placed)},
            "answer": None if x is None else {"x": x, "y": y},
        }
    )


def _connections(conn: Connection, lab_id: str) -> list[dict[str, Any]]:
    held = select(lab_connections).where(lab_connections.c.lab_id == lab_id)
    return [dict(row) for row in conn.execute(held.order_by(lab_connections.c.position)).mappings()]

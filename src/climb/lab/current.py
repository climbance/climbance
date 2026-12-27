"""A user's labs, edited in place: `docs/architecture/api/lab.md`, A user's
labs."""

import json
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, JsonValue
from sqlalchemy import Column, ColumnElement, Connection, Table, func, insert, select, update

from climb.ids import new_id
from climb.lab.open_lab import OPEN_LAB
from climb.lab.scenario import ListedLab, Scenario, Scenarios
from climb.lab.store import owned_labs, parts_of, revised
from climb.lab.system import Connection as SystemConnection
from climb.lab.system import InvalidSystem, Reason, System
from climb.lab.table import (
    lab_connections,
    lab_inputs,
    lab_parts,
    lab_requests,
    lab_workers,
    labs,
)
from climb.schema.lab import InputKind, Lab, LabPlaces
from climb.storage import Database


class Moved(Exception):
    """A part changed since the version the page holds."""


class LabMissing(Exception):
    """The user has no such lab, or the lab no such part."""


class Versions(BaseModel):
    """The version of each part a page shows, by the part's id."""

    model_config = ConfigDict(extra="forbid")

    workers: dict[str, int] = Field(max_length=32)
    inputs: dict[str, int] = Field(max_length=32)


class LabStore:
    def __init__(self, root: Database) -> None:
        self.root = root

    def opened(self, user_id: str, scenario: Scenario = OPEN_LAB) -> Lab:
        """The user's latest lab, or one created on the first visit."""
        if not (held := self._used(user_id)):
            with self.root.begin() as conn:
                _one_at_a_time(conn, user_id)
                if conn.execute(owned_labs(user_id)).first() is None:
                    _copied(conn, user_id, scenario)
            held = self._used(user_id)
        return self.get(user_id, held[0][0])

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
                scenario=scenarios.get(scenario),
            )
            for lab_id, created_at, scenario, used_at in self._used(user_id)
        ]

    def _used(self, user_id: str) -> list[tuple[str, datetime, str, datetime]]:
        sent = (
            select(func.max(lab_requests.c.created_at))
            .where(lab_requests.c.lab_id == labs.c.id)
            .scalar_subquery()
        )
        # of the two, the one that is not null where no request was sent
        used = func.greatest(labs.c.created_at, sent).label("used_at")
        query = (
            select(labs.c.id, labs.c.created_at, labs.c.scenario, used)
            .where(labs.c.user_id == user_id)
            .order_by(used.desc(), labs.c.id)
        )
        with self.root.connect() as conn:
            return [(row[0], row[1], row[2], row[3]) for row in conn.execute(query)]

    def get(self, user_id: str, lab_id: str) -> Lab:
        """Raises `LabMissing` for another user's lab too."""
        found = self._read((labs.c.user_id == user_id) & (labs.c.id == lab_id))
        if not found:
            raise LabMissing(lab_id)
        return found[0]

    def all(self, user_id: str) -> list[Lab]:
        return self._read(labs.c.user_id == user_id)

    def _read(self, which: ColumnElement[bool]) -> list[Lab]:
        query = select(labs).where(which).order_by(labs.c.created_at)
        with self.root.connect() as conn:
            return [
                Lab.model_validate(
                    {
                        **row,
                        "workers": _parts(conn, lab_workers, row["id"]),
                        "inputs": _parts(conn, lab_inputs, row["id"]),
                        "connections": _connections(conn, row["id"]),
                        "places": _places(conn, row["id"]),
                    }
                )
                for row in conn.execute(query).mappings().all()
            ]

    def save_worker(self, user_id: str, lab_id: str, part_id: str, code: str, version: int) -> int:
        return self._saved(user_id, lab_id, lab_workers.c.code, part_id, code, version)

    def save_input(self, user_id: str, lab_id: str, part_id: str, text: str, version: int) -> int:
        return self._saved(user_id, lab_id, lab_inputs.c.text, part_id, text, version)

    def _saved(
        self, user_id: str, lab_id: str, column: Column[Any], part_id: str, text: str, version: int
    ) -> int:
        """The part's new version. A save repeated after its answer was lost
        finds its own text, and changes nothing."""
        table = column.table
        lab = owned_labs(user_id).where(labs.c.id == lab_id).scalar_subquery()
        part = (table.c.lab_id == lab) & (table.c.id == part_id)
        with self.root.begin() as conn:
            held = conn.execute(select(table.c.version, column).where(part).with_for_update())
            row = held.first()
            if row is None:
                raise LabMissing(part_id)
            if row[1] == text:
                return row[0]
            if row[0] != version:
                raise Moved(part_id)
            conn.execute(
                update(table).where(part).values({column.name: text, "version": version + 1})
            )
        return version + 1

    def save_places(
        self, user_id: str, lab_id: str, places: LabPlaces, *, unplaced_only: bool
    ) -> LabPlaces:
        """The places the lab then holds. `unplaced_only` leaves each part that
        has a place where it stands."""
        with self.root.begin() as conn:
            # locked, so of two pages placing a new lab the first one does
            owned = owned_labs(user_id).where(labs.c.id == lab_id).with_for_update()
            if conn.execute(owned).first() is None:
                raise LabMissing(lab_id)
            known = set(conn.scalars(select(lab_parts.c.id).where(lab_parts.c.lab_id == lab_id)))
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


def system_of(lab: Lab, versions: Versions) -> tuple[System, dict[str, JsonValue]]:
    """The system and the inputs a request runs, where the page shows the lab
    as it is."""
    if {each.id: each.version for each in lab.workers} != versions.workers or {
        each.id: each.version for each in lab.inputs
    } != versions.inputs:
        raise Moved("the lab")
    system = System(
        inputs=[each.id for each in lab.inputs],
        workers={each.id: each.code for each in lab.workers},
        connections=[SystemConnection(**each.model_dump()) for each in lab.connections],
        output=lab.output,
        names={each.id: each.name for each in (*lab.inputs, *lab.workers)},
    )
    values: dict[str, JsonValue] = {}
    for each in lab.inputs:
        try:
            values[each.id] = each.text if each.kind is InputKind.TEXT else json.loads(each.text)
        except ValueError:
            raise InvalidSystem(Reason(text=f"The input {each.name} is not JSON.")) from None
    return system, values


def _one_at_a_time(conn: Connection, user_id: str) -> None:
    # two tabs on a first visit, or a create sent twice, would make two labs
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
    filled(conn, lab_id, system, samples)
    # the code an edit made before any request is discarded to
    revised(conn, lab_id, system)
    return lab_id


def filled(conn: Connection, lab_id: str, system: System, inputs: Mapping[str, JsonValue]) -> None:
    """Each part of the system, stored in a lab that has none."""
    connections = [each.model_dump() for each in system.connections]
    for table, rows in (
        (lab_parts, parts_of(system)),
        (lab_workers, [_first(part, code=code) for part, code in system.workers.items()]),
        (lab_inputs, [_first(part, **_typed(inputs[part])) for part in system.inputs]),
        (lab_connections, [{"position": at, **each} for at, each in enumerate(connections)]),
    ):
        if rows:
            conn.execute(insert(table), [{"lab_id": lab_id, **row} for row in rows])


def _first(part_id: str, **fields: str) -> dict[str, Any]:
    return {"id": part_id, "version": 1, **fields}


def _typed(sample: JsonValue) -> dict[str, str]:
    if isinstance(sample, str):
        return {"kind": InputKind.TEXT, "text": sample}
    return {"kind": InputKind.JSON, "text": json.dumps(sample, indent=2, ensure_ascii=False)}


def _parts(conn: Connection, table: Table, lab_id: str) -> list[dict[str, Any]]:
    """The rows of one kind of part, each with its name."""
    query = (
        select(table, lab_parts.c.name)
        .join(lab_parts, (lab_parts.c.lab_id == table.c.lab_id) & (lab_parts.c.id == table.c.id))
        .where(table.c.lab_id == lab_id)
        .order_by(lab_parts.c.position)
    )
    return [dict(row) for row in conn.execute(query).mappings()]


def _places(conn: Connection, lab_id: str) -> LabPlaces:
    placed = select(lab_parts.c.id, lab_parts.c.x, lab_parts.c.y).where(
        lab_parts.c.lab_id == lab_id, lab_parts.c.x.is_not(None)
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

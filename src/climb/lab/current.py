"""A user's labs, edited in place: `docs/architecture/api/lab.md`, A user's
labs."""

import json
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, JsonValue
from sqlalchemy import Column, Connection, Table, func, insert, select, update

from climb.ids import new_id
from climb.lab.starter import STARTER, Starter
from climb.lab.store import owned_labs, revised
from climb.lab.system import Connection as SystemConnection
from climb.lab.system import InvalidSystem, Reason, System
from climb.lab.table import lab_connections, lab_inputs, lab_workers, labs
from climb.schema.lab import InputKind, Lab
from climb.storage import Database


class Moved(Exception):
    """A part changed since the version the page holds."""


class LabMissing(Exception):
    """The user has no such lab, or the lab no such part."""


class Versions(BaseModel):
    """The version of each part a page shows, by the part's name."""

    model_config = ConfigDict(extra="forbid")

    workers: dict[str, int] = Field(max_length=32)
    inputs: dict[str, int] = Field(max_length=32)


class LabStore:
    def __init__(self, root: Database) -> None:
        self.root = root

    def opened(self, user_id: str, starter: Starter = STARTER) -> Lab:
        """The user's lab, copied from the starter on the first visit."""
        if not (held := self.all(user_id)):
            with self.root.begin() as conn:
                # two tabs on a first visit would copy the starter twice
                conn.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"lab.{user_id}"))))
                if conn.execute(owned_labs(user_id)).first() is None:
                    _copied(conn, user_id, starter)
            held = self.all(user_id)
        return held[0]

    def get(self, user_id: str, lab_id: str) -> Lab:
        """Raises `LabMissing` for another user's lab too."""
        found = next((each for each in self.all(user_id) if each.id == lab_id), None)
        if found is None:
            raise LabMissing(lab_id)
        return found

    def all(self, user_id: str) -> list[Lab]:
        query = select(labs).where(labs.c.user_id == user_id).order_by(labs.c.created_at)
        with self.root.connect() as conn:
            return [
                Lab.model_validate(
                    {
                        **row,
                        "workers": _parts(conn, lab_workers, row["id"]),
                        "inputs": _parts(conn, lab_inputs, row["id"]),
                        "connections": _parts(conn, lab_connections, row["id"]),
                    }
                )
                for row in conn.execute(query).mappings().all()
            ]

    def save_worker(self, user_id: str, lab_id: str, name: str, code: str, version: int) -> int:
        return self._saved(user_id, lab_id, lab_workers.c.code, name, code, version)

    def save_input(self, user_id: str, lab_id: str, name: str, text: str, version: int) -> int:
        return self._saved(user_id, lab_id, lab_inputs.c.text, name, text, version)

    def _saved(
        self, user_id: str, lab_id: str, column: Column[Any], name: str, text: str, version: int
    ) -> int:
        """The part's new version. A save repeated after its answer was lost
        finds its own text, and changes nothing."""
        table = column.table
        lab = owned_labs(user_id).where(labs.c.id == lab_id).scalar_subquery()
        part = (table.c.lab_id == lab) & (table.c.name == name)
        with self.root.begin() as conn:
            held = conn.execute(select(table.c.version, column).where(part).with_for_update())
            row = held.first()
            if row is None:
                raise LabMissing(name)
            if row[1] == text:
                return row[0]
            if row[0] != version:
                raise Moved(name)
            conn.execute(
                update(table).where(part).values({column.name: text, "version": version + 1})
            )
        return version + 1


def system_of(lab: Lab, versions: Versions) -> tuple[System, dict[str, JsonValue]]:
    """The system and the inputs a request runs, where the page shows the lab
    as it is."""
    if {each.name: each.version for each in lab.workers} != versions.workers or {
        each.name: each.version for each in lab.inputs
    } != versions.inputs:
        raise Moved("the lab")
    system = System(
        inputs=[each.name for each in lab.inputs],
        workers={each.name: each.code for each in lab.workers},
        connections=[SystemConnection(**each.model_dump()) for each in lab.connections],
        output=lab.output,
    )
    values: dict[str, JsonValue] = {}
    for each in lab.inputs:
        try:
            values[each.name] = each.text if each.kind is InputKind.TEXT else json.loads(each.text)
        except ValueError:
            raise InvalidSystem(Reason(text=f"The input {each.name} is not JSON.")) from None
    return system, values


def _copied(conn: Connection, user_id: str, starter: Starter) -> None:
    system = starter.system
    lab_id = new_id()
    conn.execute(
        insert(labs).values(
            id=lab_id, created_at=datetime.now(UTC), user_id=user_id, output=system.output
        )
    )
    filled(conn, lab_id, starter)
    # the code an edit made before any request is discarded to
    revised(conn, lab_id, system)


def filled(conn: Connection, lab_id: str, starter: Starter) -> None:
    """Each part of the starter, stored in a lab that has none."""
    system = starter.system
    for table, rows in (
        (lab_workers, [{"name": name, "code": code} for name, code in system.workers.items()]),
        (lab_inputs, [{"name": name, **_typed(starter.inputs[name])} for name in system.inputs]),
        (lab_connections, [each.model_dump() for each in system.connections]),
    ):
        versioned = {"version": 1} if "version" in table.c else {}
        if rows:
            conn.execute(
                insert(table),
                [
                    {"lab_id": lab_id, "position": position, **versioned, **row}
                    for position, row in enumerate(rows)
                ],
            )


def _typed(sample: JsonValue) -> dict[str, str]:
    if isinstance(sample, str):
        return {"kind": InputKind.TEXT, "text": sample}
    return {"kind": InputKind.JSON, "text": json.dumps(sample, indent=2, ensure_ascii=False)}


def _parts(conn: Connection, table: Table, lab_id: str) -> list[dict[str, Any]]:
    query = select(table).where(table.c.lab_id == lab_id).order_by(table.c.position)
    return [dict(row) for row in conn.execute(query).mappings()]

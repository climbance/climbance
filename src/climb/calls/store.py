from typing import Any

from sqlalchemy import insert, select, update

from climb.calls.table import calls
from climb.schema import Call
from climb.storage import Database


class CallLog:
    """What was asked of a model and what returned. No index by hash: several
    calls can share one prompt."""

    def __init__(self, root: Database) -> None:
        self.root = root
        # what this instance appended, so a caller reads its own tail without
        # loading the log
        self.appended: list[Call] = []

    def append(self, record: Call) -> None:
        with self.root.begin() as conn:
            conn.execute(insert(calls).values(record.model_dump()))
        self.appended.append(record)

    def all(self) -> list[Call]:
        with self.root.connect() as conn:
            rows = conn.execute(select(calls).order_by(calls.c.appended)).mappings()
            return [Call.model_validate(dict(row)) for row in rows]

    def get(self, id: str) -> Call | None:
        with self.root.connect() as conn:
            row = conn.execute(select(calls).where(calls.c.id == id)).mappings().first()
            return None if row is None else Call.model_validate(dict(row))

    def finish(self, id: str, outcome: dict[str, Any]) -> None:
        """Completes a call stored as it was sent. One erased meanwhile stays
        erased."""
        with self.root.begin() as conn:
            conn.execute(update(calls).where(calls.c.id == id).values(outcome))

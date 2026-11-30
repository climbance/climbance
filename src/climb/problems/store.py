from collections.abc import Collection
from typing import Any

from sqlalchemy import ColumnElement, RowMapping, select
from sqlalchemy.dialects.postgresql import insert

from climb.problems.table import problems
from climb.schema import Problem, ProblemStatus, RetirementReason
from climb.storage import CONFIGURATION, Database, among, called, metadata

# what a stored problem may still move: `api/problems.md` gives the states
STATUS = {"status", "retired_reason"}
# a head's stored columns; its techniques are a view
HEAD = ("id", "title", "difficulty", "target_template_id", "status", "retired_reason")


class ProblemStore:
    """Created once; only its status moves. A statement that says the wrong
    thing is retired and a new problem written, so the attempts stay with the
    record they were made against."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def put(self, record: Problem) -> None:
        if record.techniques:
            # `concepts/invariants.md`: aggregates are derived views, never
            # stored truth
            raise ValueError(f"problem {record.id} carries a view; the store keeps the record")
        stored = self.get(record.id)
        if stored is not None and stored.model_dump(exclude=STATUS) != record.model_dump(
            exclude=STATUS
        ):
            raise ValueError(f"problem {record.id} is stored, and only its status moves")
        values = record.model_dump(exclude={"techniques", *CONFIGURATION})
        with self.root.begin() as conn:
            called(conn, [record])
            conn.execute(
                insert(problems)
                .values(values)
                .on_conflict_do_update(
                    index_elements=["id"], set_={name: values[name] for name in STATUS}
                )
            )

    def get(self, id: str) -> Problem | None:
        found = self._read(problems.c.id == id)
        return found[0] if found else None

    def all(self) -> list[Problem]:
        return self._read()

    def named(self, ids: Collection[str]) -> list[Problem]:
        return self._read(among(problems.c.id, ids))

    def retire(self, problem_id: str, reason: RetirementReason) -> Problem:
        stored = self.get(problem_id)
        if stored is None:
            raise ValueError(f"no problem {problem_id}")
        # a sitting asks about each of its attempts in turn, so the second mark
        # on one problem is the loop repeating itself rather than a mistake
        if stored.status is ProblemStatus.RETIRED:
            return stored
        retired = Problem.model_validate(
            stored.model_dump() | {"status": ProblemStatus.RETIRED, "retired_reason": reason}
        )
        self.put(retired)
        return retired

    def _read(self, *where: ColumnElement[bool]) -> list[Problem]:
        # the configuration joined in the one query, where an IN list of every
        # call id cost as much as the problems themselves
        calls = metadata.tables["calls"]
        query = (
            select(
                problems,
                calls.c.id.label("call_found"),
                *(calls.c[name].label(f"call_{name}") for name in CONFIGURATION),
            )
            .outerjoin(calls, calls.c.id == problems.c.call_id)
            .where(*where)
            .order_by(problems.c.id)
        )
        with self.root.connect() as conn:
            rows = conn.execute(query).mappings().all()
        return [Problem.model_validate(_configured(row)) for row in rows]


def _configured(row: RowMapping) -> dict[str, Any]:
    stored = {column.name: row[column.name] for column in problems.c}
    if row["call_found"] is None:
        return stored | dict.fromkeys(CONFIGURATION)
    return stored | {name: row[f"call_{name}"] for name in CONFIGURATION}

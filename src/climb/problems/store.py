from collections.abc import Collection
from typing import Any

from sqlalchemy import ColumnElement, RowMapping, select
from sqlalchemy.dialects.postgresql import insert

from climb.problems.table import problems
from climb.schema import Problem, ProblemStatus, RetirementReason
from climb.schema.problem import slug_stem
from climb.storage import CONFIGURATION, Database, among, called, metadata

# the display title and retirement can change after landing
EDITABLE = {"title", "status", "retired_reason"}
# a head's stored columns; its techniques are a view
HEAD = ("id", "title", "slug", "difficulty", "target_template_id", "status", "retired_reason")


class ProblemStore:
    """A problem's title may change after landing. A problem with a defective
    statement is retired and a new problem written, so the attempts stay with
    the record they were made against."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def put(self, record: Problem) -> Problem:
        if record.techniques:
            # `concepts/invariants.md`: aggregates are derived views, never
            # stored truth
            raise ValueError(f"problem {record.id} carries a view; the store keeps the record")
        stored = self.get(record.id)
        if stored is not None:
            unchanged = EDITABLE | {"slug"}
            if stored.model_dump(exclude=unchanged) != record.model_dump(exclude=unchanged):
                raise ValueError(f"problem {record.id} is stored; only its title and status move")
            # A retry can supply the stem that Postgres suffixed.
            retry = record.slug == slug_stem(stored.title) and stored.slug.startswith(
                f"{record.slug}-"
            )
            if record.slug != stored.slug and not retry:
                raise ValueError(f"problem {record.id} already has a slug")
        values = record.model_dump(exclude={"techniques", *CONFIGURATION})
        if stored is not None:
            values["slug"] = stored.slug
        with self.root.begin() as conn:
            called(conn, [record])
            slug = conn.scalar(
                insert(problems)
                .values(values)
                .on_conflict_do_update(
                    index_elements=["id"], set_={name: values[name] for name in EDITABLE}
                )
                .returning(problems.c.slug)
            )
        return record.model_copy(update={"slug": slug})

    def get(self, id: str) -> Problem | None:
        found = self._read(problems.c.id == id)
        return found[0] if found else None

    def by_slug(self, slug: str) -> Problem | None:
        found = self._read(problems.c.slug == slug)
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

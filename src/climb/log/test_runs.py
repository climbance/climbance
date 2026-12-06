"""The runs a user's code made before submitting, and how each case went."""

from datetime import datetime

from sqlalchemy import ColumnElement, insert, select

from climb.log.table import test_run_cases, test_runs
from climb.log.users import known
from climb.schema import TestRun, TestRunHead
from climb.storage import Database


class TestRunLog:
    """Append-only: each test run is a record of its own."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def append(self, record: TestRun) -> None:
        with self.root.begin() as conn:
            known(conn, record.user_id)
            conn.execute(insert(test_runs).values(record.model_dump(exclude={"cases"})))
            conn.execute(
                insert(test_run_cases),
                [
                    one.model_dump() | {"test_run_id": record.id, "position": position}
                    for position, one in enumerate(record.cases)
                ],
            )

    def for_user(self, user_id: str, *, since: datetime | None = None) -> list[TestRun]:
        """`since` reads the runs made at or after it, so a cap is counted in
        the query rather than over the user's whole log."""
        conditions: list[ColumnElement[bool]] = [test_runs.c.user_id == user_id]
        if since is not None:
            conditions.append(test_runs.c.created_at >= since)
        return self._read(*conditions)

    def heads(self, user_id: str) -> list[TestRunHead]:
        columns = [test_runs.c[name] for name in TestRunHead.model_fields]
        query = select(*columns).where(test_runs.c.user_id == user_id)
        with self.root.connect() as conn:
            rows = conn.execute(query.order_by(test_runs.c.appended)).mappings()
            return [TestRunHead.model_validate(dict(row)) for row in rows]

    def _read(self, *where: ColumnElement[bool]) -> list[TestRun]:
        with self.root.connect() as conn:
            rows = (
                conn.execute(select(test_runs).where(*where).order_by(test_runs.c.appended))
                .mappings()
                .all()
            )
            ran = conn.execute(
                select(test_run_cases)
                .where(test_run_cases.c.test_run_id.in_([row["id"] for row in rows]))
                .order_by(test_run_cases.c.position)
            ).mappings()
            cases: dict[str, list[dict[str, object]]] = {row["id"]: [] for row in rows}
            for one in ran:
                cases[one["test_run_id"]].append(
                    {key: value for key, value in one.items() if key != "test_run_id"}
                )
        return [TestRun.model_validate(dict(row) | {"cases": cases[row["id"]]}) for row in rows]

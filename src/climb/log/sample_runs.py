"""The samples a user's code was run on before submitting, and how each went."""

from datetime import datetime

from sqlalchemy import ColumnElement, insert, select

from climb.log.table import sample_run_case_results, sample_runs
from climb.log.users import known
from climb.schema import SampleRun
from climb.storage import Database


class SampleRunLog:
    """Append-only: each run on the samples is a record of its own."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def append(self, record: SampleRun) -> None:
        with self.root.begin() as conn:
            known(conn, record.user_id)
            conn.execute(insert(sample_runs).values(record.model_dump(exclude={"results"})))
            if record.results:
                conn.execute(
                    insert(sample_run_case_results),
                    [
                        one.model_dump() | {"sample_run_id": record.id, "position": position}
                        for position, one in enumerate(record.results)
                    ],
                )

    def for_user(self, user_id: str, *, since: datetime | None = None) -> list[SampleRun]:
        """`since` reads the runs made at or after it, so a cap is counted in
        the query rather than over the user's whole log."""
        conditions: list[ColumnElement[bool]] = [sample_runs.c.user_id == user_id]
        if since is not None:
            conditions.append(sample_runs.c.created_at >= since)
        return self._read(*conditions)

    def _read(self, *where: ColumnElement[bool]) -> list[SampleRun]:
        with self.root.connect() as conn:
            rows = (
                conn.execute(select(sample_runs).where(*where).order_by(sample_runs.c.appended))
                .mappings()
                .all()
            )
            ran = conn.execute(
                select(sample_run_case_results)
                .where(sample_run_case_results.c.sample_run_id.in_([row["id"] for row in rows]))
                .order_by(sample_run_case_results.c.position)
            ).mappings()
            results: dict[str, list[dict[str, object]]] = {row["id"]: [] for row in rows}
            for one in ran:
                results[one["sample_run_id"]].append(
                    {key: value for key, value in one.items() if key != "sample_run_id"}
                )
        return [
            SampleRun.model_validate(dict(row) | {"results": results[row["id"]]}) for row in rows
        ]

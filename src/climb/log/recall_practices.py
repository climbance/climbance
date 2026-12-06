"""The forms a user ran again after a graded recall, as practice."""

from datetime import datetime

from sqlalchemy import ColumnElement, insert, select

from climb.log.recall_table import (
    recall_practice_case_results,
    recall_practices,
)
from climb.log.users import known
from climb.schema import RecallPractice
from climb.storage import Database


class RecallPracticeLog:
    """Append-only: each practice run is a record of its own."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def append(self, record: RecallPractice) -> None:
        with self.root.begin() as conn:
            known(conn, record.user_id)
            conn.execute(insert(recall_practices).values(record.model_dump(exclude={"results"})))
            if record.results:
                conn.execute(
                    insert(recall_practice_case_results),
                    [
                        one.model_dump() | {"recall_practice_id": record.id, "position": position}
                        for position, one in enumerate(record.results)
                    ],
                )

    def all(self, user_id: str, *, since: datetime | None = None) -> list[RecallPractice]:
        """`since` reads the runs made at or after it, so a cap is counted in
        the query rather than over the user's whole log."""
        conditions: list[ColumnElement[bool]] = [recall_practices.c.user_id == user_id]
        if since is not None:
            conditions.append(recall_practices.c.created_at >= since)
        with self.root.connect() as conn:
            rows = (
                conn.execute(
                    select(recall_practices)
                    .where(*conditions)
                    .order_by(recall_practices.c.appended)
                )
                .mappings()
                .all()
            )
            ran = conn.execute(
                select(recall_practice_case_results)
                .where(
                    recall_practice_case_results.c.recall_practice_id.in_(
                        [row["id"] for row in rows]
                    )
                )
                .order_by(recall_practice_case_results.c.position)
            ).mappings()
            results: dict[str, list[dict[str, object]]] = {row["id"]: [] for row in rows}
            for one in ran:
                results[one["recall_practice_id"]].append(
                    {key: value for key, value in one.items() if key != "recall_practice_id"}
                )
        return [
            RecallPractice.model_validate(dict(row) | {"results": results[row["id"]]})
            for row in rows
        ]

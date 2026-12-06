from sqlalchemy import ColumnElement, delete, insert, select
from sqlalchemy.dialects.postgresql import insert as upsert

from climb.log.table import timer_pauses, timers
from climb.log.users import known
from climb.schema import Timer
from climb.storage import Database


class TimerStore:
    """Revised as the timer runs, and kept once it stops."""

    def __init__(self, root: Database) -> None:
        self.root = root

    def put(self, record: Timer) -> None:
        row = record.model_dump(exclude={"pauses"})
        with self.root.begin() as conn:
            known(conn, record.user_id)
            conn.execute(
                upsert(timers).values(row).on_conflict_do_update(index_elements=["id"], set_=row)
            )
            # few, and moving together: written again whole
            conn.execute(delete(timer_pauses).where(timer_pauses.c.timer_id == record.id))
            if record.pauses:
                conn.execute(
                    insert(timer_pauses),
                    [
                        one.model_dump() | {"timer_id": record.id, "position": position}
                        for position, one in enumerate(record.pauses)
                    ],
                )

    def get(self, id: str, *, lock: bool = False) -> Timer | None:
        found = self._read(timers.c.id == id, lock=lock)
        return found[0] if found else None

    def all(self, user_id: str) -> list[Timer]:
        return self._read(timers.c.user_id == user_id)

    def running(self, user_id: str, problem_id: str, *, lock: bool = False) -> Timer | None:
        found = self._read(
            timers.c.user_id == user_id,
            timers.c.problem_id == problem_id,
            timers.c.stopped_at.is_(None),
            lock=lock,
        )
        return found[0] if found else None

    def _read(self, *where: ColumnElement[bool], lock: bool = False) -> list[Timer]:
        query = select(timers).where(*where).order_by(timers.c.started_at, timers.c.id)
        if lock:
            query = query.with_for_update()
        with self.root.connect() as conn:
            rows = conn.execute(query).mappings().all()
            held = conn.execute(
                select(timer_pauses)
                .where(timer_pauses.c.timer_id.in_([row["id"] for row in rows]))
                .order_by(timer_pauses.c.position)
            ).mappings()
            pauses: dict[str, list[dict[str, object]]] = {row["id"]: [] for row in rows}
            for one in held:
                pauses[one["timer_id"]].append({"at": one["at"], "until": one["until"]})
        return [Timer.model_validate(dict(row) | {"pauses": pauses[row["id"]]}) for row in rows]

from collections.abc import Awaitable, Callable
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from starlette.concurrency import run_in_threadpool

from climb.caps import RUN_CAPS, capped
from climb.ids import new_id
from climb.log.table import run_admissions, run_faults
from climb.log.users import known, lock_user
from climb.runner import RunnerError
from climb.schema import RunFault, RunKind
from climb.storage import Database, Log


def admit_run(root: Database, user_id: str, kind: RunKind, at: datetime) -> None:
    """Count a run before it starts, including concurrent runs."""
    where = (run_admissions.c.user_id == user_id) & (run_admissions.c.kind == kind)
    oldest = at - max(window for window, _, _ in RUN_CAPS)
    with root.begin() as conn:
        known(conn, user_id)
        lock_user(conn, user_id)
        previous: list[datetime] = conn.scalar(select(run_admissions.c.starts).where(where)) or []
        starts = [start for start in previous if start >= oldest]
        capped(
            lambda since: sum(start >= since for start in starts),
            at,
            kind.value.replace("_", " ") + "s",
        )
        claim = insert(run_admissions).values(user_id=user_id, kind=kind, starts=[*starts, at])
        conn.execute(
            claim.on_conflict_do_update(
                index_elements=["user_id", "kind"], set_={"starts": claim.excluded.starts}
            )
        )


class Faulted(ValueError):
    """The sandbox answered no result for the run, which still counts."""


class RunFaultLog(Log[RunFault]):
    def __init__(self, root: Database) -> None:
        super().__init__(root, run_faults, RunFault)

    def for_user(
        self, user_id: str, *, kind: RunKind | None = None, since: datetime | None = None
    ) -> list[RunFault]:
        conditions = [run_faults.c.user_id == user_id]
        if kind is not None:
            conditions.append(run_faults.c.kind == kind)
        if since is not None:
            conditions.append(run_faults.c.created_at >= since)
        return self.where(*conditions)

    def counted[T](self, user_id: str, kind: RunKind, at: datetime, run: Callable[[], T]) -> T:
        """Store the runner error for an already admitted run."""
        try:
            return run()
        except RunnerError as error:
            raise self._faulted(user_id, kind, at, error) from error

    async def counted_async[T](
        self, user_id: str, kind: RunKind, at: datetime, run: Awaitable[T]
    ) -> T:
        """`counted`, awaiting the run and storing a fault on a thread."""
        try:
            return await run
        except RunnerError as error:
            raise await run_in_threadpool(self._faulted, user_id, kind, at, error) from error

    def _faulted(self, user_id: str, kind: RunKind, at: datetime, error: RunnerError) -> Faulted:
        fault = RunFault(
            id=new_id(), created_at=at, user_id=user_id, kind=kind, detail=str(error)[:2000]
        )
        self.append(fault)
        return Faulted("the sandbox failed on this run, and the run still counts")

"""The accounts nobody signed in to for a year, deleted as the account menu
deletes one: `api/sign-in.md`."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import Select, select

from climb.log.owned import account_deleted
from climb.log.table import sessions, users
from climb.log.users import lock_user
from climb.storage import Database

IDLE = timedelta(days=365)


def _idle_at(now: datetime) -> Select[str]:
    cutoff = now - IDLE
    recent = select(sessions.c.id).where(
        sessions.c.user_id == users.c.id, sessions.c.last_used_at > cutoff
    )
    return select(users.c.id).where(users.c.created_at <= cutoff, ~recent.exists())


def idle_users(root: Database, now: datetime | None = None) -> list[str]:
    """Users whose latest activity was at least 365 days ago."""
    with root.connect() as conn:
        return list(conn.execute(_idle_at(now or datetime.now(UTC)).order_by(users.c.id)).scalars())


def idle_accounts_deleted(root: Database, now: datetime | None = None) -> list[str]:
    """Recheck each candidate under the account lock before erasing its log."""
    at = now or datetime.now(UTC)
    deleted: list[str] = []
    for user_id in idle_users(root, at):
        with root.transaction(), root.begin() as conn:
            lock_user(conn, user_id)
            if conn.execute(_idle_at(at).where(users.c.id == user_id)).first():
                account_deleted(root, user_id)
                deleted.append(user_id)
    return deleted

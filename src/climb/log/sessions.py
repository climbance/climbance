import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import NamedTuple

from sqlalchemy import insert, select, update

from climb.log.table import sessions
from climb.storage import Database

# how long a sign-in lasts before the user signs in again
LIFETIME = timedelta(days=30)


# the last use is written at most this often: a write per request cost each
# request about 1.6 ms, and the idle prune reads the last use to the day
TOUCH = timedelta(minutes=1)


def opened(root: Database, user_id: str) -> str:
    """A session for the user, returning the token its cookie carries. The
    table holds the token's hash alone."""
    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    with root.begin() as conn:
        conn.execute(
            insert(sessions).values(
                id=hashed(token),
                user_id=user_id,
                created_at=now,
                expires_at=now + LIFETIME,
                last_used_at=now,
            )
        )
    return token


def revoked(root: Database, token: str) -> None:
    """Ends the session the token carries, where one is still open."""
    with root.begin() as conn:
        conn.execute(
            update(sessions)
            .where(sessions.c.id == hashed(token), sessions.c.revoked_at.is_(None))
            .values(revoked_at=datetime.now(UTC))
        )


class LiveSession(NamedTuple):
    user_id: str
    expires_at: datetime


def session_of(root: Database, token: str) -> LiveSession | None:
    """The user a token signs in as, marking the session used once a `TOUCH`
    has passed. `None` where no session carries the token, or its session
    expired or was revoked."""
    now = datetime.now(UTC)
    id = hashed(token)
    live = select(sessions.c.user_id, sessions.c.last_used_at, sessions.c.expires_at).where(
        sessions.c.id == id, sessions.c.expires_at > now, sessions.c.revoked_at.is_(None)
    )
    with root.connect() as conn:
        found = conn.execute(live).first()
    if found is None:
        return None
    if found.last_used_at <= now - TOUCH:
        with root.begin() as conn:
            conn.execute(update(sessions).where(sessions.c.id == id).values(last_used_at=now))
    return LiveSession(found.user_id, found.expires_at)


def hashed(token: str) -> str:
    # unsalted: the token carries 256 random bits, which leaves nothing for a
    # salt to protect
    return hashlib.sha256(token.encode()).hexdigest()

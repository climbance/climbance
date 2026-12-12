from datetime import UTC, datetime, timedelta

from helpers import browsing
from sqlalchemy import event, select, update

from climb.log import LIFETIME, Provider, hashed, opened, signed_in
from climb.log.table import sessions


def stored(database) -> list:
    with database.connect() as conn:
        return list(conn.execute(select(sessions)))


def test_a_session_is_stored_under_its_token_s_hash(database):
    """The cookie carries the token, and a copy of the table would sign every
    user in if it carried the token too."""
    user_id = signed_in(database, Provider.GITHUB, "583231", "solver@example.com")

    token = opened(database, user_id)

    (session,) = stored(database)
    assert session.id == hashed(token) != token
    assert session.user_id == user_id
    assert session.revoked_at is None


def test_a_session_lasts_its_lifetime(database):
    user_id = signed_in(database, Provider.GITHUB, "583231", "solver@example.com")
    before = datetime.now(UTC)

    opened(database, user_id)

    (session,) = stored(database)
    assert session.expires_at - session.created_at == LIFETIME
    assert before <= session.created_at <= datetime.now(UTC)


def test_offline_access_ends_at_the_original_session_expiry(database):
    client = browsing(database, "u-4f9c2a")
    (session,) = stored(database)
    response = client.get("/api/me")
    assert response.headers["cache-control"] == "no-store"
    assert datetime.fromisoformat(response.headers["x-session-expires"]) == session.expires_at
    client.delete("/api/session")
    refused = client.get("/api/me")
    assert refused.status_code == 401
    assert "x-session-expires" not in refused.headers


def test_every_sign_in_opens_a_session_of_its_own(database):
    """A second browser signing in leaves the first one signed in."""
    user_id = signed_in(database, Provider.GITHUB, "583231", "solver@example.com")

    assert opened(database, user_id) != opened(database, user_id)
    assert len(stored(database)) == 2


def test_a_session_records_its_last_use(database):
    """The idle prune counts an account from its sessions' last use."""
    client = browsing(database, "u-4f9c2a")
    with database.begin() as conn:
        conn.execute(update(sessions).values(last_used_at=datetime.now(UTC) - timedelta(days=3)))

    client.get("/api/me")

    (session,) = stored(database)
    assert session.last_used_at > datetime.now(UTC) - timedelta(minutes=1)


def writes(database, client) -> int:
    sent: list[str] = []
    listen = lambda _c, _r, statement, *_: sent.append(statement)  # noqa: E731
    event.listen(database.engine, "after_cursor_execute", listen)
    try:
        assert client.get("/api/me").status_code == 200
    finally:
        event.remove(database.engine, "after_cursor_execute", listen)
    return sum(one.startswith("UPDATE") for one in sent)


def test_requests_within_a_minute_write_the_last_use_once(database):
    """A write per request cost each about 1.6 ms, and the idle prune reads
    the last use to the day."""
    client = browsing(database, "u-4f9c2a")
    with database.begin() as conn:
        conn.execute(update(sessions).values(last_used_at=datetime.now(UTC) - timedelta(minutes=2)))

    assert [writes(database, client) for _ in range(2)] == [1, 0]

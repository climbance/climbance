from datetime import UTC, datetime, timedelta

from commands import connected, run_cli
from sqlalchemy import select, update

from climb.log import Provider, hashed, idle_accounts_deleted, idle_users, opened, signed_in
from climb.log.table import sessions, users

NOW = datetime(2027, 12, 1, tzinfo=UTC)


def months_ago(months: int) -> datetime:
    return NOW - timedelta(days=round(months * 365 / 12))


def idle_since(database, email: str, months: int) -> str:
    """A user signed in once through a session last used `months` ago."""
    user_id = signed_in(database, Provider.GOOGLE, f"google-{email}", email)
    opened(database, user_id)
    with database.begin() as conn:
        conn.execute(update(users).where(users.c.id == user_id).values(created_at=months_ago(30)))
        conn.execute(
            update(sessions)
            .where(sessions.c.user_id == user_id)
            .values(created_at=months_ago(30), last_used_at=months_ago(months))
        )
    return user_id


def kept(database) -> set[str]:
    with database.connect() as conn:
        return set(conn.execute(select(users.c.id)).scalars())


def test_an_account_idle_a_year_goes_and_a_recent_one_stays(database):
    gone = idle_since(database, "gone@example.com", 12)
    recent = idle_since(database, "recent@example.com", 11)

    assert idle_accounts_deleted(database, NOW) == [gone]

    assert kept(database) == {recent}


def test_a_session_in_use_keeps_an_account_whose_other_browser_is_idle(database):
    """The latest of every session counts, not the first found."""
    user_id = idle_since(database, "two@example.com", 20)
    recent = hashed(opened(database, user_id))
    with database.begin() as conn:
        conn.execute(
            update(sessions).where(sessions.c.id == recent).values(last_used_at=months_ago(1))
        )

    assert idle_users(database, NOW) == []


def test_a_user_no_sign_in_names_counts_from_its_minting(database):
    user_id = signed_in(database, Provider.GITHUB, "github-3", "bare@example.com")

    now = datetime.now(UTC)
    assert idle_users(database, now + timedelta(days=364)) == []
    assert idle_users(database, now + timedelta(days=366)) == [user_id]


def test_the_terminal_prunes_without_a_confirmation(database, monkeypatch, capsys):
    """`climb log prune` runs from the server's timer, so it reads no stdin."""
    idle_since(database, "gone@example.com", 400)
    connected(database, monkeypatch)

    run_cli(monkeypatch, "log", "prune")

    assert "deleted 1 accounts" in capsys.readouterr().out
    assert kept(database) == set()


def test_prune_keeps_a_candidate_who_signed_back_in(database, monkeypatch):
    user_id = idle_since(database, "returned@example.com", 20)

    def scanned(root, at):
        found = idle_users(root, at)
        assert found == [user_id]
        session_id = hashed(opened(root, user_id))
        with root.begin() as conn:
            conn.execute(
                update(sessions).where(sessions.c.id == session_id).values(last_used_at=NOW)
            )
        return found

    monkeypatch.setattr("climb.log.idle.idle_users", scanned)
    assert idle_accounts_deleted(database, NOW) == []
    assert kept(database) == {user_id}

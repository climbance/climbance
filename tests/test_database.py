import threading
import time
from concurrent.futures import ThreadPoolExecutor

from database import emptied
from sqlalchemy import func, insert, inspect, select, text

from climb.calls.table import calls
from climb.storage import metadata


def call_row(id: str) -> dict:
    return {
        "id": id,
        "created_at": "2026-09-11T08:00:00Z",
        "model": "a-model",
        "effort": "medium",
        "prompt": "a prompt",
        "prompt_hash": "0123456789ab",
        "response": "{}",
    }


def test_the_worker_s_database_is_built_by_the_migrations(database):
    """The tables a test writes to are the ones a deployment runs, rather than
    ones the metadata creates on its own."""
    with database.engine.connect() as conn:
        head = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
        tables = set(
            conn.execute(
                text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
            ).scalars()
        )

    assert head
    assert tables >= set(metadata.tables)


def test_the_migrations_build_the_declared_tables_and_foreign_keys(database):
    """`database/schema.md` is drawn from the declarations, so a migration
    that adds or drops a table or a key differently would make it wrong."""
    built = inspect(database.engine)
    names = set(built.get_table_names()) - {"alembic_version"}
    migrated = {(name, (), "") for name in names} | {
        (name, tuple(key["constrained_columns"]), key["referred_table"])
        for name in names
        for key in built.get_foreign_keys(name)
    }
    declared = {(name, (), "") for name in metadata.tables} | {
        (table.name, tuple(key.column_keys), key.referred_table.name)
        for table in metadata.tables.values()
        for key in table.foreign_key_constraints
    }

    assert sorted(migrated ^ declared) == []


def test_a_test_starts_on_an_empty_database(database):
    """Every table but the helper call the fixture stores for the shared
    helpers."""
    with database.engine.connect() as conn:
        ids = conn.execute(select(calls.c.id)).scalars().all()
        held = conn.execute(select(func.count()).select_from(metadata.tables["problems"]))

        assert (ids, held.scalar_one()) == (["call-1"], 0)


def test_emptying_removes_every_row_and_restarts_the_append_order(database):
    """A later test reads no row this one wrote, and numbers its first row as
    this one did."""
    with database.engine.begin() as conn:
        conn.execute(insert(calls), [call_row("c1"), call_row("c2")])

    emptied(database.engine)

    with database.engine.begin() as conn:
        assert conn.execute(select(func.count()).select_from(calls)).scalar_one() == 0
        conn.execute(insert(calls), [call_row("c3")])
        assert conn.execute(select(calls.c.appended)).scalar_one() == 1


def test_a_transaction_held_on_one_thread_is_not_joined_from_another(database):
    """The API's requests share one `Database` across threads, so a held
    transaction is per thread: another request's write joining it would
    commit or roll back with a request it has nothing to do with."""
    other: list[object] = []
    with database.transaction(), database.begin() as held:
        thread = threading.Thread(target=lambda: other.append(_joined(database)))
        thread.start()
        thread.join()

    assert other and other[0] is not held


def _joined(database):
    with database.begin() as conn:
        return conn


BLOCKED = text(
    "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()"
    " AND wait_event_type = 'Lock'"
)


def test_emptying_gives_way_to_a_write_the_test_left_running(database, database_engine):
    """The write holds a row that the emptying needs, and needs one it holds."""
    with database_engine.begin() as conn:
        conn.execute(text("INSERT INTO users VALUES ('u-4f9c2a', now())"))
        # in the order the emptying takes them
        tables = conn.execute(
            text("SELECT tablename FROM pg_tables WHERE tablename IN ('calls', 'users')")
        ).scalars()
        first, second = tables

    with ThreadPoolExecutor() as pool, database_engine.connect() as watching:
        # one transaction would read the activity once
        watching.execution_options(isolation_level="AUTOCOMMIT")
        with database_engine.begin() as writing:
            # the emptying's own wait is then the one refused
            writing.execute(text("SET LOCAL deadlock_timeout = '20s'"))
            writing.execute(text(f"SELECT FROM {second} FOR UPDATE"))
            emptying = pool.submit(emptied, database_engine)
            deadline = time.monotonic() + 5
            while not watching.execute(BLOCKED).scalar_one():
                assert time.monotonic() < deadline
                time.sleep(0.01)
            writing.execute(text(f"SELECT FROM {first} FOR UPDATE"))
        emptying.result(timeout=10)
        for table in (first, second):
            assert watching.execute(text(f"SELECT count(*) FROM {table}")).scalar_one() == 0

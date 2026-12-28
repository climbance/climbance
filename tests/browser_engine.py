"""The engine the browser tests open: `web-app/browser-tests.md`."""

import os
import signal
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

import uvicorn
from alembic import command
from alembic.config import Config
from database import ROOT, server_url
from sqlalchemy import create_engine, make_url, text

from climb.api.app import create_app
from climb.storage import Database

STOPS = (signal.SIGTERM, signal.SIGINT)


@contextmanager
def fresh_database(server: str) -> Iterator[str]:
    """A migrated database of this run's own, dropped when the run ends."""
    name = f"climb_browser_{uuid4().hex[:12]}"
    url = make_url(server).set(database=name).render_as_string(hide_password=False)
    admin = create_engine(server, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    try:
        config = Config(str(ROOT / "alembic.ini"))
        config.attributes["url"] = url
        command.upgrade(config, "head")
        yield url
    finally:
        # Ctrl+C arrives twice: from the terminal and from the test runner
        for stop in STOPS:
            signal.signal(stop, signal.SIG_IGN)
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))
        admin.dispose()


class Announced(uvicorn.Server):
    async def startup(self, sockets=None) -> None:
        await super().startup(sockets)
        port = self.servers[0].sockets[0].getsockname()[1]
        print(f"engine on port {port}", flush=True)


def main() -> None:
    server = server_url()
    if server is None:
        sys.exit("TEST_DATABASE_URL names no Postgres server")
    # each function runs in a local subprocess, whatever `.env` names
    os.environ.pop("CLIMB_BROKER", None)
    # uvicorn raises the signal again once it has stopped, which would end the
    # process before the database is dropped
    for stop in STOPS:
        signal.signal(stop, lambda *_: sys.exit(0))
    with fresh_database(server) as url:
        app = create_app(Database(url=url), dev_login="local", pages=Path(sys.argv[1]))
        # a page watching a lab holds its response open
        config = uvicorn.Config(app, port=0, log_level="warning", timeout_graceful_shutdown=1)
        Announced(config).run()


if __name__ == "__main__":
    main()

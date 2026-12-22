import os
import threading
import time
from collections.abc import Callable, Iterator

import pytest
import uvicorn
from fastapi import FastAPI

from climb.cli.transport import CREDENTIALS

# a commit hook's GIT_DIR, inherited by a test's `git init`, made the real
# repository bare and put the test's commit on the branch
for key in [key for key in os.environ if key.startswith("GIT_")]:
    del os.environ[key]

# what signing in reads, so a developer's own clients or dev login user reach no
# route and no command
SIGN_IN = (
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GITHUB_CLIENT_ID",
    "GITHUB_CLIENT_SECRET",
    "CLIMB_ORIGIN",
    "CLIMB_SECRET",
    "CLIMB_DEV_LOGIN",
)

# the Postgres fixtures, one database per worker
pytest_plugins = ["database"]


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    # a test is an integration test exactly when it takes a database, so the
    # mark follows the fixture rather than a list someone keeps
    for item in items:
        if {"database", "database_engine"} & set(getattr(item, "fixturenames", ())):
            item.add_marker(pytest.mark.integration)
    # a timing beside the suite's other workers reads their load, not the page
    if "budget" not in config.getoption("markexpr"):
        timed = [item for item in items if item.get_closest_marker("budget")]
        config.hook.pytest_deselected(items=timed)
        items[:] = [item for item in items if item not in timed]


@pytest.fixture(autouse=True)
def no_subscription_cli(monkeypatch):
    """A test never runs `claude` or `codex`: each would spend the author's
    quota and answer differently every run."""

    def refused(argv, *_):
        raise AssertionError(f"a test ran {argv[0]}")

    monkeypatch.setattr("climb.calls.subscription.run", refused)


@pytest.fixture(autouse=True)
def off_the_developer_machine(tmp_path, monkeypatch):
    """Nothing outside the repo decides a test's outcome.

    `main` loads `.env` from the working directory and reads the environment
    for defaults, so a developer's own key or user id would otherwise reach
    every command a test runs.
    """
    monkeypatch.chdir(tmp_path)
    # CLIMB_BROKER too: a developer's broker would answer every run a
    # test makes, in a container rather than the local subprocess
    for name in ("DATABASE_URL", "CLIMB_BROKER", *CREDENTIALS, *SIGN_IN):
        monkeypatch.delenv(name, raising=False)


@pytest.fixture(scope="module")
def serve() -> Iterator[Callable[[FastAPI], str]]:
    """An app on a port of its own, for a client that opens a real socket."""
    servers: list[tuple[uvicorn.Server, threading.Thread]] = []

    def started(app: FastAPI) -> str:
        server = uvicorn.Server(uvicorn.Config(app, port=0, log_level="error"))
        thread = threading.Thread(target=server.run)
        thread.start()
        servers.append((server, thread))
        while not server.started:
            time.sleep(0.01)
        return f"http://127.0.0.1:{server.servers[0].sockets[0].getsockname()[1]}"

    yield started
    for server, thread in servers:
        server.should_exit = True
        thread.join()

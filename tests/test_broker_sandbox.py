import asyncio
import json
import shutil
import subprocess
import time
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import cast

import pytest
from climb_harness import grade, load_task
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.testclient import WebSocketTestSession

from climb.broker import create_app
from climb.broker.container import IMAGE, Finished, docker, kill, remove_leftovers
from climb.calls import Reply
from climb.lab.models import ModelCall
from climb.lab.session import opened
from climb.runner.ai import Socket, through_broker

DOUBLE = "def solve(n):\n    return n * 2\n"

LAB_WORKERS = {
    "double": DOUBLE.replace("solve", "double"),
    "reach": (
        "import socket\n\n\ndef reach():\n    try:\n"
        "        socket.create_connection(('1.1.1.1', 53), timeout=1).close()\n"
        "    except OSError:\n        return 'refused'\n    return 'allowed'\n"
    ),
    "ask": (
        "from lab import call_model\n\n\n"
        "def ask(prompt):\n    return call_model(prompt, tier='small').text\n"
    ),
    "count": (
        "from pydantic import BaseModel\n\nfrom lab import call_model\n\n\n"
        "class Count(BaseModel):\n    n: int\n\n\n"
        "def count(prompt):\n    return call_model(prompt, tier='small', json=Count).data\n"
    ),
    "spin": "def spin():\n    while True:\n        pass\n",
    "hog": "def hog():\n    return len(bytearray(1 << 30))\n",
}

TASK = Path(__file__).parent.parent / "packages/harness/tests/retrieval/task.json"

# one case per confinement the broker's flags claim, answered from inside the
# container. /var/tmp is writable by anyone and sits on the root filesystem,
# where gVisor mounts a tmpfs over /tmp whatever the root allows
PROBES = (
    "import os, socket\n"
    "\n"
    "\n"
    "def solve(probe):\n"
    "    try:\n"
    "        if probe == 'user':\n"
    "            return os.getuid()\n"
    "        if probe == 'network':\n"
    "            socket.create_connection(('1.1.1.1', 53), timeout=1).close()\n"
    "        if probe == 'write':\n"
    "            open('/var/tmp/probe', 'w').close()\n"
    "    except OSError:\n"
    "        return 'refused'\n"
    "    return 'allowed'\n"
)

# a case that exhausts memory, and a case after it that asks for nothing
MEMORY = (
    "def solve(probe):\n"
    "    if probe == 'memory':\n"
    "        return len(bytearray(1 << 30))\n"
    "    return 'answered'\n"
)

# a case that spawns without bound, and a case after it that asks for nothing
PROCESSES = (
    "import os, time\n"
    "\n"
    "\n"
    "def solve(probe):\n"
    "    if probe == 'processes':\n"
    "        try:\n"
    "            for _ in range(200):\n"
    "                if os.fork() == 0:\n"
    "                    time.sleep(10)\n"
    "                    os._exit(0)\n"
    "        except OSError:\n"
    "            return 'refused'\n"
    "        return 'allowed'\n"
    "    return 'answered'\n"
)

KILLS_ENTRY = "import os\n\n\ndef solve():\n    os.kill(os.getppid(), 9)\n"

# opens another process's memory for writing, which seccomp cannot refuse: it
# reads no path. The entry process and the container's init run as the case's
# user, so only the ptrace access check stands between them
WRITES_MEMORY = (
    "import os\n"
    "\n"
    "\n"
    "def solve(target):\n"
    "    pid = os.getppid() if target == 'entry' else 1\n"
    "    try:\n"
    "        open(f'/proc/{pid}/mem', 'r+b').close()\n"
    "    except OSError:\n"
    "        return 'refused'\n"
    "    return 'allowed'\n"
)

EXITS = "import os\n\n\ndef solve(n):\n    if n == 0:\n        os._exit(0)\n    return n\n"

SLEEPS = "import time\n\n\ndef solve():\n    time.sleep(60)\n"


@pytest.fixture(scope="module")
def sandbox() -> TestClient:
    """The broker as deployed: its own executor, starting a container under
    runsc. Never entered with `with`, which would remove the containers the
    other workers' runs are using."""
    if not _runsc():
        pytest.skip("a run's container needs docker's runsc runtime, which runs only on Linux")
    return TestClient(create_app())


def _runsc() -> bool:
    if shutil.which("docker") is None:
        return False
    done = subprocess.run(
        ["docker", "info", "--format", "{{json .Runtimes}}"],
        capture_output=True,
        text=True,
        check=False,
    )
    return done.returncode == 0 and "runsc" in json.loads(done.stdout)


def test_a_run_answers_from_inside_its_container(sandbox: TestClient):
    """The entry process runs as `python -c` on the submission's image, and
    needs nothing written to its read-only root."""
    response = sandbox.post("/run", json={"code": DOUBLE, "args": [[1], [2]], "cap_ms": 3000})

    assert response.status_code == 200, response.text
    assert [json.loads(each["value"]) for each in response.json()["cases"]] == [2, 4]


def test_the_container_holds_the_confinement_its_flags_claim(sandbox: TestClient):
    """A flag in the argument list says nothing about the container it started:
    only a solution inside can show the user, the network and the root."""
    run = {"code": PROBES, "args": [["user"], ["network"], ["write"]], "cap_ms": 3000}

    response = sandbox.post("/run", json=run)

    assert response.status_code == 200, response.text
    values = [json.loads(each["value"]) for each in response.json()["cases"]]
    assert values == [65534, "refused", "refused"]


def test_a_case_that_exhausts_memory_fails_alone(sandbox: TestClient):
    """A case's child holds an address-space limit under the container's
    memory, so the case raises where the host would kill the container and
    every later case with it."""
    run = {"code": MEMORY, "args": [["memory"], ["after"]], "cap_ms": 10_000}

    response = sandbox.post("/run", json=run)

    assert response.status_code == 200, response.text
    hog, after = response.json()["cases"]
    assert hog["outcome"] == "crashed"
    assert json.loads(after["value"]) == "answered"


def test_a_case_that_spawns_without_bound_fails_alone(sandbox: TestClient):
    """The process limit refuses the fork, and the container's init reaps what
    the case orphaned, so the next case still forks a child of its own."""
    run = {"code": PROCESSES, "args": [["processes"], ["after"]], "cap_ms": 10_000}

    response = sandbox.post("/run", json=run)

    assert response.status_code == 200, response.text
    spawning, after = response.json()["cases"]
    assert json.loads(spawning["value"]) == "refused"
    assert json.loads(after["value"]) == "answered"


def test_a_solution_killing_its_entry_process_leaves_every_case_answered(
    sandbox: TestClient,
):
    """The case's seccomp filter refuses the signal, so the entry process lives
    to run the next case."""
    response = sandbox.post("/run", json={"code": KILLS_ENTRY, "args": [[], []], "cap_ms": 3000})

    assert response.status_code == 200, response.text
    assert [each["outcome"] for each in response.json()["cases"]] == ["crashed", "crashed"]
    assert all("PermissionError" in each["error"] for each in response.json()["cases"])


def test_a_case_cannot_write_the_memory_of_the_entry_process_or_init(sandbox: TestClient):
    """gVisor's ptrace scope lets a process reach only its own descendants, and
    both targets are the case's ancestors."""
    run = {"code": WRITES_MEMORY, "args": [["entry"], ["init"]], "cap_ms": 3000}

    response = sandbox.post("/run", json=run)

    assert response.status_code == 200, response.text
    assert [json.loads(each["value"]) for each in response.json()["cases"]] == ["refused"] * 2


def test_a_solution_ending_its_own_process_leaves_every_case_answered(sandbox: TestClient):
    """Exit 0 with no result line is the case's crash, not the container's
    fault."""
    response = sandbox.post("/run", json={"code": EXITS, "args": [[0], [1]], "cap_ms": 3000})

    assert response.status_code == 200, response.text
    exited, after = response.json()["cases"]
    assert exited["error"] == "exited 0 without a result"
    assert json.loads(after["value"]) == 1


def test_a_run_past_the_broker_s_deadline_times_out_and_leaves_no_container(
    sandbox: TestClient,
):
    """A deadline shorter than the case's own cap stands in for a child stuck
    outside Python, so only the broker's timer and a kill by name end the
    run."""
    stopped: list[str] = []

    def stop(name: str) -> None:
        stopped.append(name)
        kill(name)

    def short(argv: list[str], stdin: bytes, limit: int, _seconds: float) -> Finished:
        return docker(argv, stdin, limit, 5.0)

    run = {"code": SLEEPS, "args": [[], []], "cap_ms": 30_000}

    response = TestClient(create_app(execute=short, stop=stop)).post("/run", json=run)

    assert response.status_code == 200, response.text
    assert [each["outcome"] for each in response.json()["cases"]] == ["timeout", "timeout"]
    (name,) = stopped
    assert _gone(name)


def test_leftover_containers_are_removed_running_or_not(sandbox: TestClient):
    """A label of this test's own, since the broker's label would reach the
    containers the other workers' runs are using."""
    label = f"climb.test-{uuid.uuid4().hex}"
    running, exited = (f"climb-leftover-{uuid.uuid4().hex}" for _ in range(2))
    _leftover(running, label, ["sleep", "60"], detach=True)
    _leftover(exited, label, ["true"])

    remove_leftovers(label)

    assert _gone(running)
    assert _gone(exited)


def _leftover(name: str, label: str, command: list[str], *, detach: bool = False) -> None:
    options = ["--pull", "never", "--runtime", "runsc", "--name", name, "--label", label]
    subprocess.run(
        ["docker", "run", *(["--detach"] if detach else []), *options, IMAGE, *command],
        capture_output=True,
        check=True,
    )


def _gone(name: str) -> bool:
    # --rm removes a killed container a moment after the kill returns
    for _ in range(50):
        left = subprocess.run(
            ["docker", "ps", "--all", "--quiet", "--filter", f"name=^/{name}$"],
            capture_output=True,
            text=True,
            check=True,
        )
        if not left.stdout.strip():
            return True
        time.sleep(0.2)
    return False


# reaches the gateway, then every other way out it can name: an address, a
# name lookup and the host's loopback
AI_PROBES = """
import socket

import gateway
import numpy

found = {}


def attempt(how):
    try:
        how()
    except OSError:
        return "refused"
    return "allowed"


def index(documents, seed):
    found["gateway"] = str(numpy.asarray(gateway.embed([d["text"] for d in documents])).shape)
    found["address"] = attempt(lambda: socket.create_connection(("1.1.1.1", 53), timeout=1))
    found["name"] = attempt(lambda: socket.getaddrinfo("example.com", 443))
    found["loopback"] = attempt(lambda: socket.create_connection(("127.0.0.1", 8001), timeout=1))


def retrieve(query, k):
    return [f"{key}={value}" for key, value in sorted(found.items())]
"""


class Zeros:
    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[0.0] for _ in texts]

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return [0.0] * len(documents)

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return sum(len(query.split()) + len(d.split()) for d in documents)


class Session:
    def __init__(self, session: WebSocketTestSession) -> None:
        self.send, self.recv = session.send_text, session.receive_text


def test_an_ai_run_reaches_the_gateway_and_nothing_else(sandbox: TestClient):
    """The model's answer crosses the container's standard streams, and every
    address the component names is refused."""

    @contextmanager
    def connect(url: str) -> Iterator[Socket]:
        with sandbox.websocket_connect("/ai-run") as session:
            yield Session(session)

    task = load_task(TASK)
    launch = through_broker("http://broker", connect)
    graded = grade(task, AI_PROBES, "visible", launch=launch, models=Zeros())

    assert graded.error is None, graded.error
    assert graded.cases is not None
    assert graded.cases[0].answer == (
        "address=refused",
        f"gateway=({len(task.documents)}, 1)",
        "loopback=refused",
        "name=refused",
    )


async def test_a_lab_session_runs_its_workers_confined(
    sandbox: TestClient, serve: Callable[[FastAPI], str]
):
    """The same workers answer as they do in a local subprocess, and reach no
    network from the container."""

    async def answer(call: ModelCall, _: float) -> Reply:
        await asyncio.sleep(0.5)
        return Reply(text=call.prompt.upper())

    async def lowered(call: ModelCall, _: float) -> Reply:
        return Reply(text=call.prompt.lower())

    async with opened(LAB_WORKERS, broker=serve(cast(FastAPI, sandbox.app))) as lab:
        confined = await lab.run("reach", {})
        doubled = await lab.run("double", {"n": 21})
        asked = await lab.run("ask", {"prompt": "a"}, answer)
        # Pydantic comes with the image, and a local run would not miss it
        counted = await lab.run("count", {"prompt": '{"N": 3}'}, lowered)
        endless = await lab.run("spin", {})
        after = await lab.run("double", {"n": 1})
        hogged = await lab.run("hog", {})
    assert confined.output == "refused", confined.error
    assert (doubled.output, after.output) == (42, 2)
    assert doubled.elapsed_ms < 100
    assert asked.output == "A" and asked.elapsed_ms < 100
    assert counted.output == {"n": 3}, counted.error
    assert "ran past its limit" in (endless.error or "")
    assert "out of memory" in (hogged.error or "")

"""A session of workers, in the broker's container or in a local subprocess:
`docs/architecture/api/lab.md`."""

import asyncio
import contextlib
import json
import os
import signal
import sys
from collections.abc import AsyncGenerator, Mapping
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Protocol

from anyio import CancelScope
from pydantic import BaseModel, JsonValue, ValidationError
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import WebSocketException

ENTRY = Path(__file__).with_name("entry.py")

LIMIT_MS = 5000
# past the limit the entry process enforces: a worker stuck where no Python
# signal handler runs, or one that swallowed the signal
SLACK_SECONDS = 2.0
# the broker's wait for the slot and its container's start, copied rather than
# imported: nothing imports the process holding the container runtime's socket
START_SECONDS = 30 + 10
# one line: an output at the entry process's limit, and its error or duration
LINE_BYTES = 4 << 20
# a container's exit code after SIGKILL
KILLED = 137


class SessionFailed(RuntimeError):
    """The session's own fault, which says nothing about a worker."""


UNREACHED = "an earlier function stopped the check."


class Loaded(BaseModel):
    """A worker's inputs, or why it could not load. `optional` names the inputs
    with a default. `unreached` marks one that an earlier worker kept from
    loading."""

    inputs: list[str] = []
    optional: list[str] = []
    error: str | None = None
    unreached: bool = False


class Operation(BaseModel):
    """`elapsed_ms` is absent where the worker's process ended with it."""

    output: JsonValue = None
    error: str | None = None
    elapsed_ms: float | None = None


class ProcessEnded(Exception):
    """The workers' process ended on its own."""


class Channel(Protocol):
    async def send(self, line: str) -> None: ...

    async def receive(self) -> str:
        """The next line. After the last, `ProcessEnded` or `SessionFailed`."""
        ...

    async def close(self) -> None: ...


class Session:
    def __init__(self, channel: Channel, limit_ms: int) -> None:
        self.loaded: dict[str, Loaded] = {}
        self._channel = channel
        self._limit_ms = limit_ms
        self._ended = False
        self._one = asyncio.Lock()

    async def run(self, worker: str, inputs: Mapping[str, JsonValue]) -> Operation:
        """One operation. A worker that ends its process, or has to be stopped,
        ends the session with it."""
        if error := self.loaded[worker].error:
            return Operation(error=error)
        async with self._one:
            if self._ended:
                raise SessionFailed("the session has ended")
            await self._channel.send(json.dumps({"worker": worker, "inputs": dict(inputs)}))
            return await self._answer(worker, Operation)

    async def load(self, workers: Mapping[str, str]) -> None:
        await self._channel.send(json.dumps({"workers": dict(workers), "limit_ms": self._limit_ms}))
        try:
            async with asyncio.timeout(START_SECONDS):
                await self._channel.receive()
        except (TimeoutError, ProcessEnded) as fault:
            raise SessionFailed(f"the session did not start: {fault}") from fault
        for name in workers:
            if self._ended:
                self.loaded[name] = Loaded(error=UNREACHED, unreached=True)
            else:
                self.loaded[name] = await self._answer(name, Loaded)

    async def _answer[T: (Loaded, Operation)](self, worker: str, kind: type[T]) -> T:
        try:
            async with asyncio.timeout(self._limit_ms / 1000 + SLACK_SECONDS):
                return kind.model_validate_json(await self._channel.receive())
        except TimeoutError:
            error = f"{worker} ran past its limit of {self._limit_ms} ms and was stopped."
        except ProcessEnded as ended:
            error = f"{worker} ended the session's process: {ended}."
        except ValidationError as unreadable:
            await self._end()
            raise SessionFailed("the session answered an unreadable line") from unreadable
        except BaseException:
            # a later answer would be read as the next operation's
            await self._end()
            raise
        await self._end()
        return kind(error=error)

    async def _end(self) -> None:
        self._ended = True
        await self._channel.close()


@asynccontextmanager
async def opened(
    workers: Mapping[str, str], *, broker: str | None = None, limit_ms: int = LIMIT_MS
) -> AsyncGenerator[Session]:
    """The workers loaded, by name, in the broker's container, or in a local
    subprocess where no broker is given. Leaving ends the session."""
    channel = await (BrokerChannel.to(broker) if broker else LocalChannel.start())
    try:
        session = Session(channel, limit_ms)
        await session.load(workers)
        yield session
    finally:
        # shielded: a caller cancelled mid-operation still frees the slot
        with CancelScope(shield=True):
            await channel.close()


class BrokerChannel:
    def __init__(self, socket: ClientConnection) -> None:
        self._socket = socket

    @classmethod
    async def to(cls, base: str) -> BrokerChannel:
        url = base.replace("http", "ws", 1).rstrip("/") + "/lab-run"
        try:
            # a line inside the broker's message is encoded once more
            return cls(await connect(url, max_size=2 * LINE_BYTES, close_timeout=2))
        except (OSError, WebSocketException) as fault:
            raise SessionFailed(f"the broker at {base} answered nothing: {fault}") from fault

    async def send(self, line: str) -> None:
        # a closed connection is reported by the read that follows, which may
        # still hold the reason
        with contextlib.suppress(WebSocketException):
            await self._socket.send(line)

    async def receive(self) -> str:
        try:
            message: dict[str, Any] = json.loads(await self._socket.recv())
        except WebSocketException as fault:
            raise SessionFailed(f"the broker closed the session: {fault}") from fault
        if "line" in message:
            return message["line"]
        if message.get("how") == "exited":
            # the host kills a container past its memory limit
            killed = message["exit"] == KILLED
            raise ProcessEnded("out of memory" if killed else f"exit {message['exit']}")
        raise SessionFailed(f"the broker ended the session: {json.dumps(message)[:2000]}")

    async def close(self) -> None:
        await self._socket.close()


class LocalChannel:
    def __init__(self, process: asyncio.subprocess.Process) -> None:
        assert process.stdin is not None and process.stdout is not None
        self._process, self._stdin, self._stdout = process, process.stdin, process.stdout

    @classmethod
    async def start(cls) -> LocalChannel:
        # -P keeps the entry's directory off the path. A session of its own, so
        # what a worker started ends with it
        return cls(
            await asyncio.create_subprocess_exec(
                sys.executable, "-P", "-s", str(ENTRY),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
                env={"PYTHONHASHSEED": "0", "PATH": os.environ.get("PATH", "")},
                limit=LINE_BYTES,
                start_new_session=True,
            )
        )  # fmt: skip

    async def send(self, line: str) -> None:
        with contextlib.suppress(ConnectionError):
            self._stdin.write(line.encode() + b"\n")
            await self._stdin.drain()

    async def receive(self) -> str:
        try:
            line = await self._stdout.readline()
        except ValueError as fault:
            raise SessionFailed("the session wrote a line past its limit") from fault
        if not line:
            raise ProcessEnded(f"exit {await self._process.wait()}")
        return line.decode()

    async def close(self) -> None:
        with contextlib.suppress(ProcessLookupError, PermissionError):
            os.killpg(self._process.pid, signal.SIGKILL)
        await self._process.wait()

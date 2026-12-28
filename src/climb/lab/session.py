"""A session of workers, in the broker's container or in a local subprocess:
`docs/architecture/api/lab.md`."""

import asyncio
import contextlib
import json
import os
import signal
import sys
import time
from collections.abc import AsyncGenerator, Mapping
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Protocol

from anyio import CancelScope
from pydantic import BaseModel, ConfigDict, Field, JsonValue, TypeAdapter, ValidationError
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import WebSocketException

from climb.lab.models import (
    TEXT_BYTES,
    Answer,
    CallFailed,
    CallRefused,
    Checked,
    ModelCall,
    too_long,
    unanswered,
    unheard,
    used,
)
from climb.schema.lab import WorkerInput

ENTRY = Path(__file__).with_name("entry.py")

LIMIT_MS = 5000
# past the limit the entry process enforces: a worker stuck where no Python
# signal handler runs, or one that swallowed the signal
SLACK_SECONDS = 2.0
# one operation in real time, its waits for a model included. The broker's own
# limit on a session is above it
OPERATION_SECONDS = 300.0
# the broker's wait for the slot and its container's start, copied rather than
# imported: nothing imports the process holding the container runtime's socket
START_SECONDS = 30 + 10
# one line: an output at the entry process's limit, and its error or duration
LINE_BYTES = 4 << 20
# a container's exit code after SIGKILL
KILLED = 137


class SessionFailed(RuntimeError):
    """The session's own fault, which says nothing about a worker."""


class SandboxBusy(SessionFailed):
    """Every slot stayed taken for as long as a session waits for one."""


UNREACHED = "an earlier function stopped the check."


class Loaded(BaseModel):
    """A worker's inputs, or why it could not load. `optional` names the inputs
    with a default. `unreached` marks one that an earlier worker kept from
    loading."""

    model_config = ConfigDict(extra="forbid")

    inputs: list[str] = []
    optional: list[str] = []
    error: str | None = None
    unreached: bool = False

    @property
    def parameters(self) -> list[WorkerInput]:
        return [WorkerInput(name=each, optional=each in self.optional) for each in self.inputs]


class Operation(BaseModel):
    """`elapsed_ms` is the time of the worker's code, without its waits."""

    model_config = ConfigDict(extra="forbid")

    output: JsonValue = None
    error: str | None = None
    elapsed_ms: float = Field(default=0.0, ge=0, allow_inf_nan=False)


class Called(BaseModel):
    """A worker's call to a model, after `elapsed_ms` of its code."""

    model_config = ConfigDict(extra="forbid")

    call: ModelCall
    elapsed_ms: float = Field(ge=0, allow_inf_nan=False)


class CheckedReply(BaseModel):
    """Whether the last reply matched the class its call named, and why not."""

    model_config = ConfigDict(extra="forbid")

    checked: str | None
    elapsed_ms: float = Field(ge=0, allow_inf_nan=False)


LOADED = TypeAdapter[Loaded](Loaded)
OPERATED = TypeAdapter[Called | CheckedReply | Operation](Called | CheckedReply | Operation)


class ProcessEnded(Exception):
    """The workers' process ended on its own."""


class Stopped(Exception):
    """The worker's error, where its process is of no further use."""


class CodeTime:
    """How long an operation's code has run, without its waits. The sandbox
    reports it, and shares a process with the worker, so the figure is held
    between its last one and the time measured here."""

    def __init__(self) -> None:
        self.elapsed_ms = 0.0
        self.measured_ms = 0.0
        self._since = time.perf_counter()

    def resumed(self) -> None:
        self._since = time.perf_counter()

    def paused(self, reported_ms: float | None = None) -> None:
        """With no figure reported, the time measured since the last one."""
        ran = (time.perf_counter() - self._since) * 1000
        self.measured_ms += ran
        reported = self.elapsed_ms + ran if reported_ms is None else reported_ms
        self.elapsed_ms = min(max(reported, self.elapsed_ms), self.measured_ms)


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

    async def run(
        self,
        worker: str,
        inputs: Mapping[str, JsonValue],
        answer: Answer = unanswered,
        checked: Checked = unheard,
    ) -> Operation:
        """One operation, each of its calls to a model answered by `answer`. A
        worker that ends its process, or has to be stopped, ends the session."""
        if error := self.loaded[worker].error:
            return Operation(error=error)
        async with self._one:
            if self._ended:
                raise SessionFailed("the session has ended")
            code = CodeTime()
            try:
                return await self._operated(worker, inputs, answer, checked, code)
            except Stopped as stopped:
                await self._end()
                return Operation(error=str(stopped), elapsed_ms=code.elapsed_ms)
            except BaseException:
                # a later answer would be read as the next operation's
                await self._end()
                raise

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
                continue
            try:
                self.loaded[name] = await self._line(name, LOADED, self._most_seconds)
            except Stopped as stopped:
                await self._end()
                self.loaded[name] = Loaded(error=str(stopped))

    @property
    def _most_seconds(self) -> float:
        return self._limit_ms / 1000 + SLACK_SECONDS

    async def _operated(
        self,
        worker: str,
        inputs: Mapping[str, JsonValue],
        answer: Answer,
        checked: Checked,
        code: CodeTime,
    ) -> Operation:
        line: dict[str, Any] | None = {"worker": worker, "inputs": dict(inputs)}
        whole = asyncio.timeout(OPERATION_SECONDS)
        try:
            async with whole:
                while True:
                    if line is not None:
                        code.resumed()
                        await self._channel.send(json.dumps(line))
                    left = self._most_seconds - code.measured_ms / 1000
                    try:
                        said = await self._line(worker, OPERATED, left)
                    except BaseException:
                        code.paused()
                        raise
                    code.paused(said.elapsed_ms)
                    if isinstance(said, Operation):
                        return said.model_copy(update={"elapsed_ms": code.elapsed_ms})
                    if isinstance(said, CheckedReply):
                        # the code goes on without an answer to it
                        line = None
                        code.resumed()
                        await checked(said.checked)
                        continue
                    line = await self._answered(worker, answer, said.call, code.elapsed_ms)
        except TimeoutError:
            if not whole.expired():
                raise
            raise Stopped(
                f"{worker} ran past the limit of {OPERATION_SECONDS:g} seconds of real time, "
                "its waits for a model included."
            ) from None

    async def _answered(
        self, worker: str, answer: Answer, call: ModelCall, elapsed_ms: float
    ) -> dict[str, Any]:
        """The line that answers the call. The sandbox has nothing to say until
        it is sent, so a line before that is a second call."""

        async def replied() -> dict[str, Any]:
            if too_long(call.read):
                raise CallRefused(f"The prompt is over the limit of {TEXT_BYTES} bytes.")
            # the store refuses one in a JSON value
            if call.expects is not None and "\\u0000" in json.dumps(call.expects):
                raise CallRefused("The class for the reply holds a null character.")
            reply = await answer(call, elapsed_ms)
            if too_long(reply.text or ""):
                raise CallFailed(f"The reply is over the limit of {TEXT_BYTES} bytes.", reply)
            return {"text": reply.text or ""} | used(reply)

        listening = asyncio.create_task(self._channel.receive())
        replying = asyncio.create_task(replied())
        try:
            await asyncio.wait({listening, replying}, return_when=asyncio.FIRST_COMPLETED)
            if listening.done():
                listening.result()
                raise Stopped(f"{worker} went on while it waited for a model, and was stopped.")
            return replying.result()
        except ProcessEnded as ended:
            raise Stopped(_exited(worker, ended)) from ended
        except CallFailed as failed:
            text = failed.reply and failed.reply.text
            kept = None if text is None or too_long(text) else text
            return {"failed": str(failed), "text": kept} | failed.used
        finally:
            listening.cancel()
            replying.cancel()
            await asyncio.gather(listening, replying, return_exceptions=True)

    async def _line[T](self, worker: str, kind: TypeAdapter[T], seconds: float) -> T:
        try:
            async with asyncio.timeout(seconds):
                return kind.validate_json(await self._channel.receive())
        except TimeoutError:
            said = f"{worker} ran past its limit of {self._limit_ms} ms and was stopped."
            raise Stopped(said) from None
        except ProcessEnded as ended:
            raise Stopped(_exited(worker, ended)) from ended
        except ValidationError as unreadable:
            raise SessionFailed("the session answered an unreadable line") from unreadable

    async def _end(self) -> None:
        self._ended = True
        await self._channel.close()


def _exited(worker: str, ended: ProcessEnded) -> str:
    return f"{worker} ended the session's process: {ended}."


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
        if "refused" in message:
            raise SandboxBusy(f"the broker refused the session: {message['refused']}")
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

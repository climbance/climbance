"""An AI run or a lab session: the container's lines relayed both ways over one
WebSocket. The container's standard streams are its only channel, as
`sandbox/README.md` gives."""

import asyncio
import contextlib
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from anyio import CancelScope
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from climb.broker.container import STARTUP_MS, Stop, container_name

# the harness's own cap on a grading, and the container's start
AI_SECONDS = 600 + STARTUP_MS / 1000
# the most the driver may write in one grading, its calls and its answers
AI_OUTPUT = 256 << 20
# one line: an `embed` call carries a corpus's texts
AI_LINE = 64 << 20
# the same three for a lab session, whose caller ends it. The seconds are a
# backstop, so no caller holds the slot for good: above the lab's own limit of
# 300 on one operation, and the loading before it
LAB_SECONDS = 330 + STARTUP_MS / 1000
# every prompt a worker sends counts, beside its output
LAB_OUTPUT = 256 << 20
LAB_LINE = 4 << 20
# the tail of the entry process's standard error a failed run reports
STDERR_TAIL = 2000

type Spawn = Callable[[str], list[str]]


@dataclass(frozen=True)
class Limits:
    seconds: float
    output: int
    line: int


router = APIRouter()


@router.websocket("/ai-run")
async def ai_run(socket: WebSocket) -> None:
    state = socket.app.state
    limits = Limits(AI_SECONDS, AI_OUTPUT, AI_LINE)
    await _admitted(socket, state.submission_slot, state.ai_spawn, limits)


@router.websocket("/lab-run")
async def lab_run(socket: WebSocket) -> None:
    state = socket.app.state
    limits = Limits(LAB_SECONDS, LAB_OUTPUT, LAB_LINE)
    await _admitted(socket, state.lab_slots, state.lab_spawn, limits)


async def _admitted(
    socket: WebSocket, slot: asyncio.Lock | asyncio.Semaphore, spawn: Spawn, limits: Limits
) -> None:
    """The first message is the entry process's header, and each later one a
    line for its standard input. Each reply is `{"line": ...}`, and the last
    `{"exit": ...}`."""
    await socket.accept()
    state = socket.app.state
    header = await socket.receive_text()
    # read from here on, so a caller leaving the queue is seen
    first = asyncio.create_task(socket.receive_text())
    try:
        await asyncio.wait_for(slot.acquire(), state.wait_seconds)
    except TimeoutError:
        first.cancel()
        await _close(
            socket, {"refused": f"other runs held the sandbox past {state.wait_seconds} s"}
        )
        return
    try:
        if first.done() and first.exception():
            return
        await _close(socket, await relay(socket, header, first, spawn, state.stop, limits))
    finally:
        first.cancel()
        slot.release()


async def _forward(stdout: asyncio.StreamReader, socket: WebSocket, most: int) -> str:
    written = 0
    while True:
        try:
            line = await stdout.readline()
        except ValueError:  # the stream limit was reached before a newline
            return "overflowed"
        if not line:
            return "exited"
        written += len(line)
        if written > most:
            return "overflowed"
        await socket.send_text(json.dumps({"line": line.decode(errors="replace").rstrip("\n")}))


async def relay(
    socket: WebSocket,
    header: str,
    first: asyncio.Task[str],
    spawn: Spawn,
    stop: Stop,
    limits: Limits,
) -> dict[str, object]:
    """`first` is the read already waiting for the caller's next message."""
    name = container_name()
    process = await asyncio.create_subprocess_exec(
        *spawn(name),
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        limit=limits.line,
    )
    assert process.stdin and process.stdout and process.stderr
    stdin, stdout, stderr = process.stdin, process.stdout, process.stderr
    tail = bytearray()

    async def into() -> None:
        """Returns once the caller has gone."""
        message: Awaitable[str] = first
        with contextlib.suppress(WebSocketDisconnect):
            while True:
                line = (await message).encode() + b"\n"
                # a driver may close its input and still be answering
                with contextlib.suppress(ConnectionError):
                    stdin.write(line)
                    await stdin.drain()
                message = socket.receive_text()

    async def out() -> str:
        output = await _forward(stdout, socket, limits.output)
        if output == "exited":
            await process.wait()
        return output

    async def err() -> None:
        while chunk := await stderr.read(1 << 16):
            tail.extend(chunk)
            del tail[:-STDERR_TAIL]

    stdin.write(header.encode().rstrip(b"\n") + b"\n")
    feeding = asyncio.create_task(into())
    draining = asyncio.create_task(err())
    forwarding = asyncio.create_task(out())
    how = "abandoned"
    try:
        async with asyncio.timeout(limits.seconds):
            # a driver waiting for a reply writes nothing, so the caller's
            # leaving is seen on its own side alone
            await asyncio.wait({forwarding, feeding}, return_when=asyncio.FIRST_COMPLETED)
            if forwarding.done():
                how = forwarding.result()
    except TimeoutError:
        how = "expired"
    except WebSocketDisconnect:
        pass
    finally:
        # shielded: a cancelled route would otherwise be cancelled again at the
        # first await here, and leave the container running
        with CancelScope(shield=True):
            feeding.cancel()
            forwarding.cancel()
            await asyncio.wait({feeding, forwarding})
            if how != "exited":
                with contextlib.suppress(ProcessLookupError):
                    process.kill()
                await run_in_threadpool(stop, name)
                # a partial line left in the pipe would hold up process.wait()
                while await stdout.read(1 << 16):
                    pass
            stdin.close()
            await process.wait()
            await draining
    return {"exit": process.returncode, "how": how, "stderr": tail.decode(errors="replace")}


async def _close(socket: WebSocket, last: dict[str, object]) -> None:
    with contextlib.suppress(WebSocketDisconnect, RuntimeError):
        await socket.send_text(json.dumps(last))
        await socket.close()

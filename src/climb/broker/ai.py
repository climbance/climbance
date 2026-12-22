"""An AI task's run: the driver's lines relayed both ways over one WebSocket.

The container's standard streams are its only channel, so a model call leaves
the sandbox as a line the API answers. `sandbox/README.md` gives why.
"""

import asyncio
import contextlib
import json
from collections.abc import Awaitable, Callable

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from climb.broker.container import STARTUP_MS, Stop, container_name

# the harness's own cap on a grading, and the container's start
AI_SECONDS = 600 + STARTUP_MS / 1000
# the most the driver may write in one grading, its calls and its answers
AI_OUTPUT = 256 << 20
# one line: an `embed` call carries a corpus's texts
AI_LINE = 64 << 20
# the tail of the driver's standard error a failed grading reports
STDERR_TAIL = 2000

type Spawn = Callable[[str], list[str]]

router = APIRouter()


@router.websocket("/ai-run")
async def ai_run(socket: WebSocket) -> None:
    """The first message is the driver's header, and each later one a line
    for its standard input. Each reply is `{"line": ...}`, and the last
    `{"exit": ...}`."""
    await socket.accept()
    state = socket.app.state
    header = await socket.receive_text()
    slot: asyncio.Lock = state.lab_slot
    # read from here on, so a caller leaving the queue is seen
    first = asyncio.create_task(socket.receive_text())
    try:
        await asyncio.wait_for(slot.acquire(), state.wait_seconds)
    except TimeoutError:
        first.cancel()
        await _close(
            socket, {"refused": f"another run held the sandbox past {state.wait_seconds} s"}
        )
        return
    try:
        if first.done() and first.exception():
            return
        await _close(socket, await relay(socket, header, first, state.spawn, state.stop))
    finally:
        first.cancel()
        slot.release()


async def _forward(stdout: asyncio.StreamReader, socket: WebSocket) -> str:
    written = 0
    while True:
        try:
            line = await stdout.readline()
        except ValueError:  # the stream limit was reached before a newline
            return "overflowed"
        if not line:
            return "exited"
        written += len(line)
        if written > AI_OUTPUT:
            return "overflowed"
        await socket.send_text(json.dumps({"line": line.decode(errors="replace").rstrip("\n")}))


async def relay(
    socket: WebSocket, header: str, first: asyncio.Task[str], spawn: Spawn, stop: Stop
) -> dict[str, object]:
    """`first` is the read already waiting for the caller's next message."""
    name = container_name()
    process = await asyncio.create_subprocess_exec(
        *spawn(name),
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        limit=AI_LINE,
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
        output = await _forward(stdout, socket)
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
        async with asyncio.timeout(AI_SECONDS):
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
        feeding.cancel()
        forwarding.cancel()
        # not `gather`, which replaces an outer cancellation with a child's own
        await asyncio.wait({feeding, forwarding})
        if how != "exited":
            with contextlib.suppress(ProcessLookupError):
                process.kill()
            await run_in_threadpool(stop, name)
            # Drain a partial line so the pipe cannot hold up process.wait().
            while await stdout.read(1 << 16):
                pass
        stdin.close()
        returncode = await process.wait()
        await draining
    return {"exit": returncode, "how": how, "stderr": tail.decode(errors="replace")}


async def _close(socket: WebSocket, last: dict[str, object]) -> None:
    with contextlib.suppress(WebSocketDisconnect, RuntimeError):
        await socket.send_text(json.dumps(last))
        await socket.close()

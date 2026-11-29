"""An AI task's run: the driver's lines relayed both ways over one WebSocket.

The container's standard streams are its only channel, so a model call leaves
the sandbox as a line the API answers. `sandbox/README.md` gives why.
"""

import asyncio
import contextlib
import json
from collections.abc import Callable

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
    admission: asyncio.Lock = state.admission
    try:
        await asyncio.wait_for(admission.acquire(), state.wait_seconds)
    except TimeoutError:
        await _close(
            socket, {"refused": f"another run held the sandbox past {state.wait_seconds} s"}
        )
        return
    try:
        await _close(socket, await relay(socket, header, state.spawn, state.stop))
    finally:
        admission.release()


async def relay(socket: WebSocket, header: str, spawn: Spawn, stop: Stop) -> dict[str, object]:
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
    written = 0

    async def out() -> str:
        nonlocal written
        while line := await stdout.readline():
            written += len(line)
            if written > AI_OUTPUT:
                return "overflowed"
            await socket.send_text(json.dumps({"line": line.decode(errors="replace").rstrip("\n")}))
        return "exited"

    async def into() -> None:
        with contextlib.suppress(WebSocketDisconnect, ConnectionError):
            while True:
                stdin.write((await socket.receive_text()).encode() + b"\n")
                await stdin.drain()

    async def err() -> None:
        while chunk := await stderr.read(1 << 16):
            tail.extend(chunk)
            del tail[:-STDERR_TAIL]

    stdin.write(header.encode().rstrip(b"\n") + b"\n")
    feeding = asyncio.create_task(into())
    draining = asyncio.create_task(err())
    try:
        how = await asyncio.wait_for(out(), AI_SECONDS)
    except TimeoutError:
        how = "expired"
    except WebSocketDisconnect:
        how = "abandoned"
    feeding.cancel()
    if how != "exited":
        # the client alone: the container outlives it, and is stopped by name
        process.kill()
        await run_in_threadpool(stop, name)
    with contextlib.suppress(ConnectionError):
        stdin.close()
    returncode = await process.wait()
    await draining
    return {"exit": returncode, "how": how, "stderr": tail.decode(errors="replace")}


async def _close(socket: WebSocket, last: dict[str, object]) -> None:
    with contextlib.suppress(WebSocketDisconnect, RuntimeError):
        await socket.send_text(json.dumps(last))
        await socket.close()

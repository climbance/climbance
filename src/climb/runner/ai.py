"""An AI task's grading through the broker: the harness's `Launch`, with each
model call the driver makes answered here, outside the sandbox."""

import json
from collections.abc import Callable
from contextlib import AbstractContextManager
from typing import Protocol, cast

from climb_harness.grade import Answer, Launch, LaunchFailed, exchange
from websockets.sync.client import connect


class Socket(Protocol):
    def send(self, message: str) -> None: ...

    def recv(self) -> str: ...


type Connect = Callable[[str], AbstractContextManager[Socket]]


def opened(url: str) -> AbstractContextManager[Socket]:
    # no size bound: an `embed` reply carries a corpus's vectors, and the
    # broker bounds what the driver writes
    return cast(AbstractContextManager[Socket], connect(url, max_size=None))


def through_broker(base: str, connect_to: Connect = opened) -> Launch:
    url = base.replace("http", "ws", 1).rstrip("/") + "/ai-run"

    def launch(stdin: bytes, answer: Answer) -> bytes:
        out = bytearray()
        with connect_to(url) as socket:
            socket.send(stdin.decode().rstrip("\n"))
            while True:
                message = cast(dict[str, object], json.loads(socket.recv()))
                if isinstance(line := message.get("line"), str):
                    reply = exchange(line.encode(), answer)
                    if reply is None:
                        out += line.encode() + b"\n"
                    else:
                        socket.send(reply.decode().rstrip("\n"))
                    continue
                if message.get("how") == "exited" and message.get("exit") == 0:
                    return bytes(out)
                raise LaunchFailed(f"the broker's run ended: {json.dumps(message)[:2000]}")

    return launch

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from climb_harness import Generated, Generator, Grading, Recorded, Recording

from climb.ai_recordings import generate
from climb.calls import Transport
from climb.schema import Call, Configuration
from climb.schema.ai_task import LandingCall


@dataclass
class LandingLog:
    request: str
    calls: list[LandingCall]

    def append(self, record: Call) -> None:
        self.calls.append(LandingCall(call=record, request=self.request))

    def made_by(self, user_id: str, since: datetime) -> int:
        raise ValueError("landing calls have no user")


def live_generation(
    transport: Transport, configuration: Configuration, calls: list[LandingCall]
) -> Generator:
    def live(request: str) -> Generated:
        _, answer = generate(transport, LandingLog(request, calls), configuration, request)
        return answer

    return live


def _missing(request: str) -> Generated:
    raise ValueError("a replay asked for a call its recordings do not hold")


class Run(Protocol):
    def __call__(self, *, generator: Generator | None) -> Grading: ...


def replayed(run: Run, live: Generator | None) -> tuple[Grading, Grading]:
    if live is None:
        return run(generator=None), run(generator=None)
    kept: list[Recording] = []
    first = run(generator=Recorded(live, [], kept.append))
    replay = Recorded(_missing, kept, lambda _: None)
    second = run(generator=replay)
    if first != second or any(replay.waiting.values()):
        raise ValueError("a landing grading differs from its replay")
    return first, second

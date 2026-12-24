"""The simulated time of a running request:
`docs/architecture/api/lab-requests.md`, The lab's clock."""

import asyncio
import time


class Clock:
    """Runs up to `until` and waits there, so the time never passes a step the
    server has yet to take. `pace` is simulated seconds per real second."""

    def __init__(self, at: float, pace: float = 1.0) -> None:
        self.until = at
        self._from = at
        self._since = time.monotonic()
        self._pace = pace

    @property
    def now(self) -> float:
        return min(self.until, self._from + (time.monotonic() - self._since) * self._pace)

    def advance(self, until: float) -> None:
        self._from, self._since = self.now, time.monotonic()
        self.until = until

    async def reached(self) -> None:
        while (left := self.until - self.now) > 0:
            await asyncio.sleep(left / self._pace)

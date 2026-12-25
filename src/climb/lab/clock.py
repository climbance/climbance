"""The simulated time of a running request:
`docs/architecture/api/lab-requests.md`, The lab's clock."""

import asyncio
import contextlib
import time


class Clock:
    """Runs up to `until` and waits there, so the time never passes a step the
    server has yet to take. `pace` is simulated seconds per real second."""

    def __init__(self, at: float, pace: float = 1.0) -> None:
        self.until = at
        self._from = at
        self._since = time.monotonic()
        self._pace = pace
        self._skipping = asyncio.Event()

    @property
    def now(self) -> float:
        if self._skipping.is_set():
            return self.until
        return min(self.until, self._from + (time.monotonic() - self._since) * self._pace)

    def advance(self, until: float) -> None:
        self._from, self._since = self.now, time.monotonic()
        self.until = until

    def skip(self) -> None:
        """From here on, each moment is reached as soon as it is known."""
        self._skipping.set()

    def seconds_to(self, moment: float) -> float:
        """The real seconds left, were the clock free to run there."""
        return max(0.0, moment - self.now) / self._pace

    async def reached(self) -> None:
        while (left := self.until - self.now) > 0:
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(self._skipping.wait(), left / self._pace)

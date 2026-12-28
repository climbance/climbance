"""The requests this server is running, one a lab:
`docs/architecture/api/lab-requests.md`, A running request."""

import asyncio
import contextlib
import json
import logging
from collections.abc import AsyncGenerator, Callable
from typing import NamedTuple

from anyio import CancelScope
from anyio.to_thread import run_sync
from pydantic import JsonValue

from climb.calls import Reply
from climb.lab.calling import LabCalling
from climb.lab.clock import Clock
from climb.lab.current import LabMissing, LabStore, Versions, system_of
from climb.lab.flow import Plan, Step, flowed
from climb.lab.models import Asking, LabModels
from climb.lab.recorded import RecordedRequest, RecordedTexts, read, read_texts
from climb.lab.session import SessionFailed
from climb.lab.steps import AlreadyRecorded, Busy, LabSteps, RequestOver
from climb.lab.store import LabHistory
from climb.lab.system import InvalidSystem, startable
from climb.schema.lab import LabRequest, RequestState
from climb.storage import Database

# the most one worker's output may weigh too
INPUTS_BYTES = 1 << 20
# how long the stream of changes stays silent, so nothing between closes it
SILENT_SECONDS = 15.0

logger = logging.getLogger(__name__)


class Live:
    """A send from its acceptance to the request's end."""

    def __init__(self, client_id: str) -> None:
        self.client_id = client_id
        self.request_id: str | None = None
        self.clock: Clock | None = None
        self.scope = CancelScope()
        # when a call is sent and when its reply is due, which the page is told
        # as the clock gets there
        self.moments: list[float] = []
        # recorded, or refused
        self.answered = asyncio.Event()
        self.over = asyncio.Event()


class Told(NamedTuple):
    """One change in a lab: its latest request, or none before any."""

    latest: RecordedRequest | None


class LabRuns:
    """`pace` is simulated seconds per real second. With no `models`, a call to
    a model fails in the worker's code."""

    def __init__(self, root: Database, pace: float = 1.0, models: LabModels | None = None) -> None:
        self.pace = pace
        self.models = models
        self._labs = LabStore(root)
        self._history = LabHistory(root)
        self._steps = LabSteps(root)
        self._calling = LabCalling(root)
        self._live: dict[str, Live] = {}
        # set at the lab's next change, by the lab's id
        self._changed: dict[str, asyncio.Event] = {}
        # a task nothing names can be collected before it ends
        self._tasks: set[asyncio.Task[None]] = set()

    async def send(
        self,
        user_id: str,
        lab_id: str,
        client_id: str,
        versions: Versions,
        *,
        broker: str | None = None,
    ) -> RecordedRequest:
        """The request as it starts. Raises before anything is recorded where
        the lab moved, runs another request or cannot run."""
        lab = await run_sync(self._labs.get, user_id, lab_id)
        if (first := self._live.get(lab_id)) and first.client_id == client_id:
            await first.answered.wait()
        if (before := await run_sync(self._sent, lab_id, client_id)) is not None:
            return before
        # ends a request a stopped server left running, which would refuse this
        await run_sync(self.latest, user_id, lab_id)
        system, inputs = system_of(lab, versions)
        fits(inputs)
        if lab_id in self._live:
            raise Busy(lab_id)
        worker_inputs = {each.id: each.inputs for each in lab.workers}
        startable(system, worker_inputs)
        # held from here, so a second send meanwhile is refused
        live = self._live[lab_id] = Live(client_id)
        try:
            live.request_id, plan = await run_sync(
                self._steps.begin, lab_id, client_id, system, worker_inputs, inputs
            )
        except AlreadyRecorded:
            self._left(lab_id, live)
            recorded = await run_sync(self._sent, lab_id, client_id)
            assert recorded is not None
            return recorded
        except BaseException:
            self._left(lab_id, live)
            raise
        live.clock = Clock(plan.at, self.pace)
        task = asyncio.create_task(self._ran(lab_id, live, live.request_id, plan, broker))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        live.answered.set()
        self._tell(lab_id)
        return await run_sync(self.get, user_id, lab_id, live.request_id)

    def latest(self, user_id: str, lab_id: str) -> RecordedRequest | None:
        record = self._history.latest(self._labs.get(user_id, lab_id).id)
        return None if record is None else self._read(record)

    def get(self, user_id: str, lab_id: str, request_id: str) -> RecordedRequest:
        self._labs.get(user_id, lab_id)
        record = self._history.request(lab_id, request_id)
        if record is None:
            raise LabMissing(request_id)
        return self._read(record)

    def texts(self, user_id: str, lab_id: str, request_id: str, call_id: str) -> RecordedTexts:
        """What a call sent and what came back, as far as the page sees it."""
        self._labs.get(user_id, lab_id)
        record = self._history.request(lab_id, request_id)
        live = self._live.get(lab_id)
        clock = live.clock if live is not None and live.request_id == request_id else None
        if record is not None and record.state is not RequestState.RUNNING:
            clock = None
        texts = None if record is None else read_texts(self._history, record, call_id, clock)
        if texts is None:
            raise LabMissing(call_id)
        return texts

    async def cancel(self, user_id: str, lab_id: str, request_id: str) -> RecordedRequest:
        """The request once it has ended, whichever way it did."""
        await run_sync(self.get, user_id, lab_id, request_id)
        live = self._live.get(lab_id)
        if live is not None and live.request_id == request_id:
            live.scope.cancel()
            await live.over.wait()
        return await run_sync(self.get, user_id, lab_id, request_id)

    async def fast_forward(self, user_id: str, lab_id: str, request_id: str) -> RecordedRequest:
        """The request as it is now, its simulated waiting over."""
        await run_sync(self.get, user_id, lab_id, request_id)
        live = self._live.get(lab_id)
        if live is not None and live.request_id == request_id and live.clock is not None:
            live.clock.skip()
            self._tell(lab_id)
        return await run_sync(self.get, user_id, lab_id, request_id)

    async def changes(self, user_id: str, lab_id: str) -> AsyncGenerator[Told | None]:
        """The lab's latest request as it is, then again at each change, for as
        long as the caller reads."""
        last: Told | None = None
        while True:
            # taken before the read, so a change during it is not missed
            changed = self._changed.setdefault(lab_id, asyncio.Event())
            live, moment = self._live.get(lab_id), self._moment(lab_id)
            told = Told(await run_sync(self.latest, user_id, lab_id))
            # an end is stored before it is told, and a read can fall between
            if told != last:
                yield told
            last = told
            while not changed.is_set():
                left = SILENT_SECONDS
                if live is not None and live.clock is not None and moment is not None:
                    left = live.clock.seconds_to(moment)
                try:
                    await asyncio.wait_for(changed.wait(), min(left, SILENT_SECONDS))
                except TimeoutError:
                    if left <= SILENT_SECONDS and moment is not None:
                        break
                    yield None

    def _moment(self, lab_id: str) -> float | None:
        """The next moment on the lab's clock at which a call changes for the
        page."""
        live = self._live.get(lab_id)
        if live is None or live.clock is None:
            return None
        now = live.clock.now
        return min((each for each in live.moments if each > now), default=None)

    def _tell(self, lab_id: str) -> None:
        if (changed := self._changed.pop(lab_id, None)) is not None:
            changed.set()

    async def _ran(
        self, lab_id: str, live: Live, request_id: str, plan: Plan, broker: str | None
    ) -> None:
        clock = live.clock
        assert clock is not None
        state = RequestState.CANCELLED

        async def record(step: Step) -> None:
            await run_sync(self._steps.step, request_id, step)
            self._tell(lab_id)

        async def ask(models: LabModels, call: Asking, admitted: Callable[[], None]) -> Reply:
            def sent() -> None:
                live.moments += [call.sent, call.due]
                admitted()

            return await self._calling.ask(
                models, request_id, call, sent, lambda: self._tell(lab_id)
            )

        async def checked(said: str | None) -> None:
            await self._calling.checked(request_id, said)
            self._tell(lab_id)

        try:
            with live.scope:
                try:
                    state = await flowed(
                        plan,
                        clock,
                        record,
                        lambda: self._tell(lab_id),
                        broker=broker,
                        models=self.models,
                        ask=ask,
                        checked=checked,
                    )
                except SessionFailed as fault:
                    logger.warning("a lab request lost its sandbox: %s", fault)
                    state = RequestState.INTERRUPTED
            # a reply whose check never ended reached the code all the same
            await self._calling.checked(request_id, None)
            await run_sync(self._steps.end, request_id, state, clock.now)
        except RequestOver:
            pass
        except Exception:
            # the next read of the request ends it as interrupted
            logger.exception("a lab request stopped")
        finally:
            self._left(lab_id, live)

    def _left(self, lab_id: str, live: Live) -> None:
        del self._live[lab_id]
        live.answered.set()
        live.over.set()
        self._tell(lab_id)

    def _sent(self, lab_id: str, client_id: str) -> RecordedRequest | None:
        record = self._history.sent(lab_id, client_id)
        return None if record is None else self._read(record)

    def _read(self, record: LabRequest) -> RecordedRequest:
        if record.state is not RequestState.RUNNING:
            return read(self._history, record)
        live = self._live.get(record.lab_id)
        # none named yet: the request is being recorded
        if live is None or live.request_id not in (None, record.id):
            # it ended since it was read, or the server running it stopped
            with contextlib.suppress(RequestOver):
                self._steps.end(record.id, RequestState.INTERRUPTED)
            ended = self._history.request(record.lab_id, record.id)
            if ended is None:
                raise LabMissing(record.id)
            return read(self._history, ended)
        return read(self._history, record, live.clock)


def fits(inputs: dict[str, JsonValue]) -> None:
    try:
        size = len(json.dumps(inputs, ensure_ascii=False, allow_nan=False).encode())
    except ValueError as unwritable:
        said = f"The inputs cannot be kept as JSON: {unwritable}"
        raise InvalidSystem(said) from None
    if size > INPUTS_BYTES:
        raise InvalidSystem(f"The inputs are over the limit of {INPUTS_BYTES} bytes.")

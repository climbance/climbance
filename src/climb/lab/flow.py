"""How one request moves through a system:
`docs/architecture/api/lab-requests.md`, A running request."""

import logging
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from pydantic import JsonValue

from climb.calls import Reply
from climb.ids import new_id
from climb.lab.clock import Clock
from climb.lab.models import (
    NO_MODELS,
    Ask,
    Asking,
    CallFailed,
    CallRefused,
    Checked,
    Failed,
    LabModels,
    ModelCall,
    unheard,
    unrecorded,
)
from climb.lab.session import Operation, opened
from climb.lab.system import System, operation_order
from climb.schema.lab import CheckStopped, RequestState, Tier

# execution to simulated time: one real millisecond is one simulated second
SIMULATED_SECONDS_PER_MS = 1.0
# one delivery, whatever its size
DELIVERY_SECONDS = 1.0

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class NewValue:
    """Given to the request by the input `part_id`, or an operation's result."""

    id: str
    value: JsonValue
    operation_id: str | None = None
    part_id: str | None = None


@dataclass(frozen=True)
class NewDelivery:
    """To one input of an operation, or to the answer where none is named."""

    value_id: str
    sent: float
    arrives: float
    operation_id: str | None = None
    input: str | None = None


@dataclass
class Step:
    """What happened at one moment, recorded together."""

    at: float
    values: list[NewValue] = field(default_factory=list[NewValue])
    # each new operation's worker, by the operation's id
    operations: dict[str, str] = field(default_factory=dict[str, str])
    deliveries: list[NewDelivery] = field(default_factory=list[NewDelivery])
    started: str | None = None
    ended: str | None = None
    error: str | None = None


@dataclass
class Planned:
    """An operation that has not started. `awaited` counts the inputs whose
    values are not sent yet, and `ready` is when the last one sent arrives."""

    worker: str
    place: int
    awaited: int
    ready: float
    id: str = field(default_factory=new_id)
    given: dict[str, JsonValue] = field(default_factory=dict[str, JsonValue])


class Plan:
    """Of a system whose every worker can start."""

    def __init__(self, system: System, at: float) -> None:
        self.system = system
        self.at = at
        self.answered = at
        self._waiting = {
            worker: Planned(
                worker=worker,
                place=place,
                awaited=sum(each.worker == worker for each in system.connections),
                ready=at,
            )
            for place, worker in enumerate(operation_order(system))
        }

    def begun(self, inputs: dict[str, JsonValue]) -> Step:
        step = Step(at=self.at)
        for each in self._waiting.values():
            if each.awaited == 0:
                step.operations[each.id] = each.worker
        for part, value in inputs.items():
            self._sent(step, part, NewValue(id=new_id(), part_id=part, value=value))
        return step

    def next(self) -> Planned | None:
        """The operation that became ready first, ties by the system's order.
        No other can overtake it: one works at a time, and only an operation's
        end sends more."""
        ready = [each for each in self._waiting.values() if each.awaited == 0]
        if not ready:
            return None
        first = min(ready, key=lambda each: (each.ready, each.place))
        return self._waiting.pop(first.worker)

    def ended(self, operation: Planned, at: float, done: Operation) -> Step:
        step = Step(at=at, ended=operation.id, error=done.error)
        if done.error is None:
            value = NewValue(id=new_id(), operation_id=operation.id, value=done.output)
            self._sent(step, operation.worker, value)
        return step

    def _sent(self, step: Step, source: str, value: NewValue) -> None:
        step.values.append(value)
        arrives = step.at + DELIVERY_SECONDS
        for each in self.system.connections:
            if each.source != source:
                continue
            to = self._waiting[each.worker]
            to.awaited -= 1
            to.ready = max(to.ready, arrives)
            to.given[each.input] = value.value
            step.operations[to.id] = to.worker
            step.deliveries.append(
                NewDelivery(value.id, step.at, arrives, operation_id=to.id, input=each.input)
            )
        if source == self.system.output:
            step.deliveries.append(NewDelivery(value.id, step.at, arrives))
            self.answered = arrives


class Working:
    """One operation's simulated time, its code running ahead of the clock.
    `onwards` lets the clock run to a moment."""

    def __init__(
        self,
        operation_id: str,
        start: float,
        models: LabModels | None,
        ask: Ask,
        onwards: Callable[[float], None],
        failed: Failed,
    ) -> None:
        self._operation_id = operation_id
        self._ask = ask
        self._start = start
        self._waited = 0.0
        self._models = models
        self._onwards = onwards
        self._failed = failed

    def at(self, elapsed_ms: float) -> float:
        """The moment after this much code, and every wait so far."""
        return self._start + self._waited + elapsed_ms * SIMULATED_SECONDS_PER_MS

    async def answer(self, call: ModelCall, elapsed_ms: float) -> Reply:
        try:
            return await self._answered(call, elapsed_ms)
        except CallFailed as failed:
            self._failed(failed)
            raise

    async def _answered(self, call: ModelCall, elapsed_ms: float) -> Reply:
        """The reply as soon as it is there. The clock runs no further than
        the moment it is due, so a late one stops it."""
        if call.tier not in Tier:
            tiers = " or ".join(repr(str(each)) for each in Tier)
            raise CallRefused(f"There is no model tier {call.tier!r}. Use {tiers}.")
        if self._models is None:
            raise CallRefused(NO_MODELS, stops=CheckStopped.NO_MODELS)
        if not call.prompt:
            raise CallRefused("The prompt is empty.")
        tier = Tier(call.tier)
        sent = self.at(elapsed_ms)
        wait = self._models.wait(tier, call.read)
        asking = Asking(self._operation_id, tier, call.prompt, sent, sent + wait, call.expects)

        def admitted() -> None:
            # a refused call takes no simulated time
            self._waited += wait
            self._onwards(asking.due)

        return await self._ask(self._models, asking, admitted)


async def flowed(
    plan: Plan,
    clock: Clock,
    record: Callable[[Step], Awaitable[None]],
    advanced: Callable[[], None] = lambda: None,
    *,
    broker: str | None = None,
    models: LabModels | None = None,
    ask: Ask = unrecorded,
    checked: Checked = unheard,
    failed: Failed = lambda _: None,
) -> RequestState:
    """Runs every operation, and returns once the answer has arrived. `advanced`
    is told each time the clock is given a further moment to run to."""

    def onwards(until: float) -> None:
        clock.advance(until)
        advanced()

    at = plan.at
    while (operation := plan.next()) is not None:
        start = max(at, operation.ready)
        onwards(start)
        working = Working(operation.id, start, models, ask, onwards, failed)
        done = await _worked(plan.system, operation, start, clock, record, broker, working, checked)
        at = working.at(done.elapsed_ms)
        onwards(at)
        await clock.reached()
        await record(plan.ended(operation, at, done))
        if done.error is not None:
            return RequestState.FAILED
    onwards(max(at, plan.answered))
    await clock.reached()
    return RequestState.FINISHED


async def _worked(
    system: System,
    operation: Planned,
    start: float,
    clock: Clock,
    record: Callable[[Step], Awaitable[None]],
    broker: str | None,
    working: Working,
    checked: Checked,
) -> Operation:
    """The operation's result. The sandbox starts while the last input is on its
    way, and is gone once the code has run."""
    code = system.workers[operation.worker]
    # the name its errors say
    worker = system.name_of(operation.worker)
    asked = time.perf_counter()
    async with opened({worker: code}, broker=broker) as session:
        logger.info("a lab sandbox was ready in %d ms", (time.perf_counter() - asked) * 1000)
        await clock.reached()
        await record(Step(at=start, started=operation.id))
        return await session.run(worker, operation.given, working.answer, checked)

"""Runs a challenge's cases through a lab's system:
`docs/architecture/api/lab-checks.md`."""

import asyncio
import logging

from anyio.to_thread import run_sync
from pydantic import JsonValue

from climb.ids import new_id
from climb.lab.challenges import ScenarioStore
from climb.lab.checks import CheckStore, RecordedCheck, verdict
from climb.lab.current import LabMissing, LabStore, Versions, system_now, system_of
from climb.lab.running import Checking, LabRuns, Live
from climb.lab.scoring import NO_ANSWER, Case, Scoring
from climb.lab.steps import Busy, RequestOver
from climb.lab.store import LabHistory
from climb.lab.system import InvalidSystem, System, WorkerInputs, startable
from climb.schema.lab import (
    CaseFailure,
    CheckState,
    CheckStopped,
    Lab,
    LabCheckCase,
    LabRequest,
    RequestState,
    Tier,
)
from climb.storage import Database

logger = logging.getLogger(__name__)

CHANGED = "The challenge has other inputs now. Start it again in a new lab to check it."


class NothingToCheck(ValueError):
    """The lab's scenario has no cases."""


class LabChecks:
    def __init__(self, root: Database, runs: LabRuns) -> None:
        self._runs = runs
        self._labs = LabStore(root)
        self._scenarios = ScenarioStore(root)
        self._history = LabHistory(root)
        self._store = CheckStore(root)
        # what each running check runs, by the lab's id
        self._systems: dict[str, tuple[System, WorkerInputs]] = {}
        # a task nothing names can be collected before it ends
        self._tasks: set[asyncio.Task[None]] = set()

    async def start(
        self,
        user_id: str,
        lab_id: str,
        client_id: str,
        versions: Versions,
        *,
        broker: str | None = None,
    ) -> RecordedCheck:
        """The check as it starts. Raises before anything is recorded."""
        lab = await run_sync(self._labs.get, user_id, lab_id)
        if (before := await run_sync(self._store.sent, lab_id, client_id)) is not None:
            return await self._read(user_id, lab_id, before)
        # each ends what a stopped server left running
        await run_sync(self._runs.latest, user_id, lab_id)
        await run_sync(self._runs.check, user_id, lab_id)
        scored = await run_sync(self._scenarios.scored, lab.scenario)
        if scored is None:
            raise NothingToCheck("This lab has no check.")
        requirements, scoring = scored
        system = system_of(lab, versions)
        inputs = [_given(lab, case) for case in scoring.cases]
        takes: WorkerInputs = {each.id: each.inputs for each in lab.workers}
        startable(system, takes)
        if self._runs.busy(lab_id):
            raise Busy(lab_id)
        # held from here, as a request holds its lab
        check = self._runs.checking[lab_id] = Checking()
        self._systems[lab_id] = system, takes
        try:
            begun = lab_id, client_id, system, takes, requirements, scoring
            check_id = await run_sync(self._store.begin, *begun)
        except BaseException:
            self._left(lab_id, check)
            raise
        ran = self._ran(lab_id, check, check_id, system, takes, scoring, inputs, broker)
        task = asyncio.create_task(ran)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        self._runs.tell(lab_id)
        # an edit since the lab was read found no check to end
        await self.edited(user_id, lab_id)
        return await self._read(user_id, lab_id, check_id)

    async def cancel(self, user_id: str, lab_id: str, check_id: str) -> RecordedCheck:
        """The check once it has ended, whichever way it did."""
        if (check := await self._running(user_id, lab_id, check_id)) is not None:
            check.stop(CheckStopped.CANCELLED)
            await check.over.wait()
        return await self._read(user_id, lab_id, check_id)

    async def fast_forward(self, user_id: str, lab_id: str, check_id: str) -> RecordedCheck:
        """The check as it is, the simulated waiting of all its cases over."""
        if (check := await self._running(user_id, lab_id, check_id)) is not None:
            check.skip()
            self._runs.tell(lab_id)
        return await self._read(user_id, lab_id, check_id)

    async def edited(self, user_id: str, lab_id: str) -> None:
        """Ends the check of a system that is no longer the lab's. A name, or a
        worker that a request leaves out, changes nothing it checked."""
        check, checked = self._runs.checking.get(lab_id), self._systems.get(lab_id)
        if check is None or checked is None:
            return
        lab = await run_sync(self._labs.get, user_id, lab_id)
        now = system_now(lab), {each.id: each.inputs for each in lab.workers}
        if _runs(*now) != _runs(*checked):
            check.stop(CheckStopped.EDITED)

    async def _running(self, user_id: str, lab_id: str, check_id: str) -> Checking | None:
        found = await self._read(user_id, lab_id, check_id)
        return self._runs.checking.get(lab_id) if found.state is CheckState.RUNNING else None

    async def _read(self, user_id: str, lab_id: str, check_id: str) -> RecordedCheck:
        found = await run_sync(self._runs.check, user_id, lab_id, check_id)
        if found is None:
            raise LabMissing(check_id)
        return found

    async def _ran(
        self,
        lab_id: str,
        check: Checking,
        check_id: str,
        system: System,
        takes: WorkerInputs,
        scoring: Scoring,
        inputs: list[dict[str, JsonValue]],
        broker: str | None,
    ) -> None:
        try:
            for at, (case, given) in enumerate(zip(scoring.cases, inputs, strict=True)):
                if check.stopped is not None:
                    break
                live = await self._runs.begun(lab_id, new_id(), system, takes, given, broker=broker)
                await check.follow(live)
                result = await self._result(lab_id, live, scoring, case)
                if isinstance(result, CheckStopped):
                    check.stop(result)
                elif check.stopped is None:
                    await run_sync(self._store.add, check_id, at, result)
                    self._runs.tell(lab_id)
            await run_sync(self._ended, lab_id, check_id, check.stopped)
        except RequestOver:
            pass
        except Exception:
            # the next read of the check ends it
            logger.exception("a lab check stopped")
        finally:
            self._left(lab_id, check)

    async def _result(
        self, lab_id: str, live: Live, scoring: Scoring, case: Case
    ) -> LabCheckCase | CheckStopped:
        assert live.request_id is not None
        record = await run_sync(self._history.request, lab_id, live.request_id)
        if record is None:
            raise RequestOver(live.request_id)
        # left running where the server failed to record its end
        if record.state in (RequestState.INTERRUPTED, RequestState.RUNNING):
            return CheckStopped.SANDBOX
        if record.state is RequestState.CANCELLED:
            return CheckStopped.CANCELLED
        result = judged(record, scoring, case)
        provider_failed = any(each.provider_failed for each in record.model_calls)
        return CheckStopped.PROVIDER if result.missed and provider_failed else result

    def _ended(self, lab_id: str, check_id: str, stopped: CheckStopped | None) -> None:
        if stopped is not None:
            self._store.end(check_id, CheckState.NO_VERDICT, stopped)
            return
        read = self._store.read(lab_id, check_id)
        if read is None:
            raise RequestOver(check_id)
        self._store.end(check_id, verdict(read))

    def _left(self, lab_id: str, check: Checking) -> None:
        del self._runs.checking[lab_id], self._systems[lab_id]
        check.over.set()
        self._runs.tell(lab_id)


def judged(record: LabRequest, scoring: Scoring, case: Case) -> LabCheckCase:
    """Of a request that has ended."""
    failure, given = _answer(record)
    return LabCheckCase(
        request_id=record.id,
        expected=case.expected,
        missed=scoring.missed(case, NO_ANSWER if failure is not None else given),
        failure=failure,
        called_large=any(each.tier is Tier.LARGE for each in record.model_calls),
    )


def _answer(record: LabRequest) -> tuple[CaseFailure | None, JsonValue]:
    if record.state is not RequestState.FINISHED:
        return CaseFailure.REQUEST, None
    values = {each.id: each for each in record.values}
    answers = [values[each.value_id] for each in record.deliveries if each.operation_id is None]
    if not answers:
        return CaseFailure.NO_ANSWER, None
    if answers[0].cut_from is not None:
        return CaseFailure.TOO_LONG, None
    return None, answers[0].value


def _given(lab: Lab, case: Case) -> dict[str, JsonValue]:
    """The case's inputs by the lab's ids. A lab keeps the inputs it was created
    with, and the challenge can have others since."""
    ids = {each.name: each.id for each in lab.inputs}
    if ids.keys() != case.inputs.keys():
        raise InvalidSystem(CHANGED)
    return {ids[name]: value for name, value in case.inputs.items()}


def _runs(system: System, takes: WorkerInputs) -> tuple[object, ...]:
    """What a request runs, without the names."""
    ran = startable(system, takes)
    lines = {(each.worker, each.input, each.source) for each in ran.connections}
    return ran.workers, lines, ran.output

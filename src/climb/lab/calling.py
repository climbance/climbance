"""Records each call to a model around sending it:
`docs/architecture/api/lab-requests.md`, The recorded calls."""

import asyncio
from collections.abc import Callable
from time import monotonic
from typing import Any

from anyio.to_thread import run_sync
from sqlalchemy import insert, select, update

from climb.calls import CallLog, Reply, recorded
from climb.calls.ask import asked, finished
from climb.lab.credits import afforded
from climb.lab.models import Asking, CallFailed, CallRefused, LabModels
from climb.lab.steps import running
from climb.lab.table import lab_model_calls, labs
from climb.schema import Configuration
from climb.schema.lab import CallState
from climb.storage import Database


class LabCalling:
    def __init__(self, root: Database) -> None:
        self._root = root
        # a task nothing names can be collected before it ends
        self._tasks: set[asyncio.Task[Reply | CallFailed]] = set()

    async def ask(
        self,
        models: LabModels,
        request_id: str,
        call: Asking,
        admitted: Callable[[], None],
        told: Callable[[], None],
    ) -> Reply:
        """The reply. A caller cancelled meanwhile leaves the call to
        finish, since the model charges for it either way. `admitted` hears
        that the call is recorded, and `told` that its record changed."""
        left = asyncio.Event()
        task = asyncio.create_task(self._made(models, request_id, call, admitted, told, left))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        try:
            outcome = await asyncio.shield(task)
        except asyncio.CancelledError:
            left.set()
            raise
        if isinstance(outcome, CallFailed):
            raise outcome
        return outcome

    async def _made(
        self,
        models: LabModels,
        request_id: str,
        call: Asking,
        admitted: Callable[[], None],
        told: Callable[[], None],
        left: asyncio.Event,
    ) -> Reply | CallFailed:
        try:
            call_id = await run_sync(self._sent, request_id, call, models.configuration(call.tier))
        except CallRefused as refused:
            return refused
        if not left.is_set():
            admitted()
        told()
        started = monotonic()
        outcome: Reply | CallFailed
        try:
            outcome = await models.reply(call.tier, call.prompt)
        except CallFailed as failed:
            outcome = failed
        fields = _fields(started, outcome)
        error = str(outcome) if isinstance(outcome, CallFailed) else None
        state = CallState.ANSWERED if error is None else CallState.FAILED
        if left.is_set():
            state, error = CallState.UNANSWERED, None
        await run_sync(self._finished, call_id, fields, state, error)
        told()
        return outcome

    def _sent(self, request_id: str, call: Asking, configuration: Configuration) -> str:
        """Raises `RequestOver` where the request has ended, so a call is never
        sent for it, and `CallRefused` where the credits do not cover it."""
        with self._root.transaction(), self._root.begin() as conn:
            lab_id, _ = running(conn, request_id)
            owner = conn.execute(select(labs.c.user_id).where(labs.c.id == lab_id)).scalar_one()
            sent = recorded(**asked(None, _storable(call.prompt), configuration, owner))
            afforded(conn, owner, call.tier, call.prompt, sent.created_at)
            CallLog(self._root).append(sent)
            conn.execute(
                insert(lab_model_calls).values(
                    call_id=sent.id, operation_id=call.operation_id, tier=call.tier,
                    sent=call.sent, due=call.due, state=CallState.WAITING,
                )
            )  # fmt: skip
        return sent.id

    def _finished(
        self, call_id: str, fields: dict[str, Any], state: CallState, error: str | None
    ) -> None:
        """Apart from the request, which may have ended or been erased."""
        with self._root.transaction(), self._root.begin() as conn:
            conn.execute(
                update(lab_model_calls)
                .where(lab_model_calls.c.call_id == call_id)
                .values(state=state, error=error)
            )
            CallLog(self._root).finish(call_id, fields)


def _fields(started: float, outcome: Reply | CallFailed) -> dict[str, Any]:
    reply = outcome if isinstance(outcome, Reply) else outcome.reply
    if reply is None:
        # the fault behind it holds how often the provider was asked
        assert isinstance(outcome, CallFailed)
        return finished(started, outcome.__cause__ or outcome) | {"error": str(outcome)}
    # the lab's history keeps no reasoning: ADR 0003
    fields = finished(started, reply) | {"reasoning": None}
    if reply.text is None:
        return fields | {"error": str(outcome)}
    return fields | {"response": _storable(reply.text)}


def _storable(text: str) -> str:
    """A text column refuses a null character and half a surrogate pair."""
    return text.replace("\0", "\\0").encode(errors="backslashreplace").decode()

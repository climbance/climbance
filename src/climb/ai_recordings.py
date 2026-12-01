"""An AI attempt's `generate` calls answered from its recordings, and each one
none answers sent through the call log and recorded: `sandbox/README.md`."""

import json
from collections.abc import Callable
from datetime import datetime

from climb_harness import Generated, Recorded, Recording

from climb.calls import CallLog, Transport, ask
from climb.calls.ask import CallSink
from climb.ids import new_id
from climb.log import ModelRecordingLog
from climb.schema import Call, Configuration, MachineProvenance, ModelRecording
from climb.storage import Database


class GenerationFailed(Exception):
    """The provider answered no text: a fault of the grading, not a score."""


def generate(
    transport: Transport, log: CallSink, configuration: Configuration, request: str
) -> tuple[Call, Generated]:
    fields = json.loads(request)
    call, text = ask(
        transport,
        log,
        system=fields["system"],
        content=fields["prompt"],
        configuration=configuration,
        max_tokens=fields["max_tokens"],
    )
    if text is None:
        raise GenerationFailed(call.error or "the provider answered nothing")
    return call, Generated(text=text, tokens=(call.input_tokens or 0) + (call.output_tokens or 0))


def recorded(
    root: Database,
    transport: Transport,
    configuration: Configuration,
    now: Callable[[], datetime],
    *,
    ai_attempt_id: str | None = None,
    ai_task_id: str | None = None,
) -> Recorded:
    log = ModelRecordingLog(root)
    earlier = (
        log.for_attempt(ai_attempt_id)
        if ai_attempt_id is not None
        else log.for_task(ai_task_id or "")
    )
    calls = CallLog(root)
    made: list[Call] = []

    def live(request: str) -> Generated:
        call, generated = generate(transport, calls, configuration, request)
        made.append(call)
        return generated

    def record(one: Recording) -> None:
        log.append(
            ModelRecording(
                **MachineProvenance.of(made[-1]).model_dump(),
                id=new_id(),
                created_at=now(),
                ai_attempt_id=ai_attempt_id,
                ai_task_id=ai_task_id,
                request=one.request,
                response=one.response.text,
                tokens=one.response.tokens,
            )
        )

    return Recorded(
        live,
        (Recording(r.request, Generated(r.response, r.tokens)) for r in earlier),
        record,
    )

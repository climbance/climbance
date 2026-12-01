import json

from climb.assistant_reply import suggestions_in
from climb.calls.ask import ask
from climb.calls.store import CallLog
from climb.calls.transport import Transport
from climb.log.assistant import append_turn
from climb.schema import Configuration
from climb.schema.assistant import AssistantTurn
from climb.sitting import Refused
from climb.storage import Database

BUDGET = 40_000
MAX_REPLY = 2_000
CONFIGURATION = Configuration(
    model="deepseek/deepseek-v4.1-flash-1017",
    pin="baidu/fp8",
    effort="none",
)
SYSTEM = (
    "You are a coding assistant in an algorithms practice session. Help with the learner's "
    "question using the statement and current editor files. Explain your reasoning concisely "
    "and provide code when requested. The learner will run and submit code separately."
)


def answer(
    root: Database,
    transport: Transport,
    sitting_id: str,
    user_id: str,
    *,
    statement: str,
    signature: str | None,
    files: dict[str, str],
    message: str,
    earlier: list[AssistantTurn],
) -> AssistantTurn:
    content = json.dumps(
        {
            "statement": statement,
            "signature": signature,
            "editor_files": files,
            "earlier_turns": [
                {"message": turn.message, "reply": turn.reply}
                for turn in earlier
                if turn.reply is not None
            ],
            "message": message,
        },
        ensure_ascii=False,
    )
    # The byte tokenizer cannot emit more tokens than input bytes.
    # Reserve the chat wrapper and the full reply before sending.
    input_bound = len(SYSTEM.encode()) + len(content.encode()) + 256
    if sum(turn.tokens for turn in earlier) + input_bound + MAX_REPLY > BUDGET:
        raise Refused("This sitting has reached its assistant token budget.")
    calls = CallLog(root)
    try:
        call, reply = ask(
            transport,
            calls,
            system=SYSTEM,
            content=content,
            configuration=CONFIGURATION,
            max_tokens=MAX_REPLY,
            user_id=user_id,
        )
    except Exception:
        if not calls.appended:
            raise
        call, reply = calls.appended[-1], None
    turn = AssistantTurn(
        call_id=call.id,
        sitting_id=sitting_id,
        message=message,
        reply=reply,
        tokens=(call.input_tokens if call.input_tokens is not None else input_bound)
        + (call.output_tokens if call.output_tokens is not None else MAX_REPLY),
        created_at=call.created_at,
    )
    append_turn(root, turn, suggestions_in(turn.call_id, turn.reply))
    return turn

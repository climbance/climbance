import asyncio
import json
import sys
from collections.abc import Callable

import pytest
from fastapi import FastAPI

from climb.broker import create_app
from climb.broker.container import LAB_ENTRY
from climb.calls import Reply
from climb.lab import session
from climb.lab.models import TEXT_BYTES, CallFailed, CallRefused, ModelCall
from climb.lab.session import CodeTime, Session, SessionFailed, opened

DOUBLE = "def double(n):\n    return _twice(n)\n\n\ndef _twice(n):\n    return n * 2\n"
JOIN = "def join(left: str, right: str = '!') -> str:\n    return left + right\n"
ENDLESS = "def spin():\n    while True:\n        pass\n"
# swallows the entry process's own alarm
STUBBORN = (
    "def spin():\n    while True:\n        try:\n            while True:\n"
    "                pass\n        except BaseException:\n            pass\n"
)
EXITS = "import os\n\n\ndef leave():\n    os._exit(3)\n"


@pytest.fixture(scope="module", params=["direct", "through the broker"])
def broker(request: pytest.FixtureRequest, serve: Callable[[FastAPI], str]) -> str | None:
    """No broker, or one whose container is a local subprocess."""
    if request.param == "direct":
        return None
    return serve(
        create_app(
            clear=lambda: None,
            pull=lambda: None,
            stop=lambda _: None,
            lab_spawn=lambda _: [sys.executable, "-c", LAB_ENTRY],
        )
    )


async def test_any_set_of_workers_runs_in_any_order(broker: str | None):
    async with opened({"a": DOUBLE, "b": JOIN}, broker=broker) as lab:
        assert {name: each.inputs for name, each in lab.loaded.items()} == {
            "a": ["n"],
            "b": ["left", "right"],
        }
        results = [
            await lab.run("b", {"left": "x"}),
            await lab.run("a", {"n": [1, None]}),
            await lab.run("b", {"left": "x", "right": "é"}),
        ]
    assert [each.output for each in results] == ["x!", [1, None, 1, None], "xé"]
    assert all(each.elapsed_ms is not None and each.error is None for each in results)


async def test_a_worker_stays_loaded_between_operations(broker: str | None):
    counts = "_seen = []\n\n\ndef count():\n    _seen.append(1)\n    return len(_seen)\n"
    async with opened({"count": counts}, broker=broker) as lab:
        assert [(await lab.run("count", {})).output for _ in range(3)] == [1, 2, 3]


async def test_the_duration_covers_the_worker_s_code_alone():
    """A load that takes longer than the operation would otherwise count."""
    slow = "import time\ntime.sleep(0.3)\n\n\ndef nap():\n    time.sleep(0.05)\n"
    async with opened({"nap": slow}) as lab:
        took = (await lab.run("nap", {})).elapsed_ms
    assert took is not None and 50 <= took < 300


@pytest.mark.parametrize(
    ("code", "said"),
    [
        ("def _helper():\n    pass\n", "this code has none"),
        ("def a():\n    pass\n\n\ndef b():\n    pass\n", "this code has 2: a, b"),
        ("def broken(:\n", "SyntaxError"),
        ("1 / 0\n\n\ndef a():\n    pass\n", "ZeroDivisionError"),
        ("while True:\n    pass\n\n\ndef a():\n    pass\n", "ran past its limit of 200 ms"),
    ],
)
async def test_a_worker_that_cannot_load_says_why_and_leaves_the_rest(code: str, said: str):
    async with opened({"bad": code, "good": DOUBLE}, limit_ms=200) as lab:
        assert said in ((await lab.run("bad", {})).error or "")
        assert (await lab.run("good", {"n": 2})).output == 4


async def test_an_imported_function_is_not_the_worker_s_own():
    code = "from textwrap import dedent\n\n\ndef clean(text):\n    return dedent(text)\n"
    async with opened({"clean": code}) as lab:
        assert (await lab.run("clean", {"text": "  a"})).output == "a"


@pytest.mark.parametrize(
    ("code", "said"),
    [
        ("def f():\n    return _g()\n\n\ndef _g():\n    raise KeyError('k')\n", "in _g\n"),
        ("def f(missing):\n    pass\n", "missing"),
        ("def f():\n    return {1, 2}\n", "cannot be sent as JSON"),
        ("def f():\n    return float('nan')\n", "cannot be sent as JSON"),
        ("def f():\n    return 'x' * (2 << 20)\n", "over the limit"),
        ("def f():\n    raise SystemExit\n", "SystemExit"),
        (ENDLESS, "ran past its limit of 200 ms"),
    ],
)
async def test_a_failing_operation_answers_its_error_and_the_session_goes_on(
    code: str, said: str, broker: str | None
):
    async with opened({"bad": code, "good": DOUBLE}, broker=broker, limit_ms=200) as lab:
        failed = await lab.run("bad", {})
        assert said in (failed.error or "")
        assert "entry" not in (failed.error or "")
        assert (await lab.run("good", {"n": 2})).output == 4


@pytest.mark.parametrize(
    ("code", "said"),
    [(STUBBORN, "and was stopped"), (EXITS, "ended the session's process: exit 3")],
)
async def test_a_worker_that_takes_the_process_down_ends_the_session(
    code: str, said: str, broker: str | None, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(session, "SLACK_SECONDS", 0.3)
    async with opened({"bad": code, "good": DOUBLE}, broker=broker, limit_ms=200) as lab:
        assert said in ((await lab.run("bad", {})).error or "")
        with pytest.raises(SessionFailed):
            await lab.run("good", {"n": 2})


async def test_a_print_never_lands_among_the_results(broker: str | None):
    code = "def talk():\n    print('{\"output\": 1}', flush=True)\n    return 2\n"
    async with opened({"talk": code}, broker=broker) as lab:
        assert (await lab.run("talk", {})).output == 2


async def test_a_cancelled_operation_ends_the_session():
    """Its late answer would otherwise be read as the next operation's."""
    async with opened({"spin": ENDLESS}, limit_ms=2000) as lab:
        with pytest.raises(TimeoutError):
            async with asyncio.timeout(0.1):
                await lab.run("spin", {})
        with pytest.raises(SessionFailed):
            await lab.run("spin", {})


async def test_an_unreachable_broker_is_no_worker_s_error():
    with pytest.raises(SessionFailed, match="answered nothing"):
        async with opened({"a": DOUBLE}, broker="http://127.0.0.1:9"):
            pass


async def test_a_session_ended_frees_the_broker_s_slot(broker: str | None):
    for _ in range(2):
        lab: Session
        async with opened({"a": DOUBLE}, broker=broker) as lab:
            assert (await lab.run("a", {"n": 1})).output == 2


TWICE = """from lab import call_model


def ask(prompt):
    first = call_model(prompt, tier="small")
    return [first.text, call_model(first.text, tier="large").text]
"""


def asking(line: str, before: str = "pass") -> str:
    """A worker that runs `line` with `call_model` and `ModelError` at hand."""
    return (
        "import os, threading, time\n\nfrom lab import ModelError, call_model\n\n\n"
        f"def ask():\n    {before}\n    {line}\n"
    )


async def upper(call: ModelCall, _: float) -> Reply:
    return Reply(text=call.prompt.upper() + "!", input_tokens=7, output_tokens=9)


async def refusing(_: ModelCall, __: float) -> Reply:
    raise CallFailed("The provider is down.")


async def test_a_worker_goes_on_with_each_reply_a_model_gives_it(broker: str | None):
    calls: list[tuple[str, str]] = []
    code_ms: list[float] = []

    async def answer(call: ModelCall, elapsed_ms: float) -> Reply:
        calls.append((call.prompt, call.tier))
        code_ms.append(elapsed_ms)
        await asyncio.sleep(0.2)
        return await upper(call, elapsed_ms)

    async with opened({"ask": TWICE, "double": DOUBLE}, broker=broker) as lab:
        done = await lab.run("ask", {"prompt": "é"}, answer)
        after = await lab.run("double", {"n": 2})
    assert (done.output, done.error, after.output) == (["É!", "É!!"], None, 4)
    assert calls == [("é", "small"), ("É!", "large")]
    # the waits are 400 ms, and no part of the code's own time
    assert 0 < code_ms[0] <= code_ms[1] <= done.elapsed_ms < 200


async def test_a_failed_call_is_an_exception_the_code_can_catch(broker: str | None):
    caught = (
        "from lab import ModelError, call_model\n\n\ndef ask():\n    try:\n"
        "        call_model('a', tier='small')\n    except ModelError as error:\n"
        "        return str(error)\n"
    )
    workers = {"caught": caught, "ask": asking("call_model('a', tier='small')")}
    async with opened(workers, broker=broker) as lab:
        assert (await lab.run("caught", {}, refusing)).output == "The provider is down."
        failed = await lab.run("ask", {}, refusing)
        assert "lab.ModelError: The provider is down." in (failed.error or "")
        assert "entry" not in (failed.error or "")
        assert (await lab.run("ask", {}, upper)).error is None


@pytest.mark.parametrize(
    ("line", "said"),
    [
        ("call_model('a')", "missing 1 required keyword-only argument: 'tier'"),
        ("call_model(1, tier='small')", "takes the prompt and the tier as text"),
        ("call_model('\\ud800', tier='small')", "UnicodeEncodeError"),
        (f"call_model('x' * {TEXT_BYTES}, tier='small')", "The prompt is over the limit"),
        ("return object()", "Object of type object is not JSON serializable"),
    ],
)
async def test_a_wrong_call_says_why_and_the_session_goes_on(line: str, said: str):
    async with opened({"ask": asking(line), "double": DOUBLE}) as lab:
        assert said in ((await lab.run("ask", {}, upper)).error or "")
        assert (await lab.run("double", {"n": 2})).output == 4


async def test_a_reply_over_the_limit_fails_the_call():
    async def long(_: ModelCall, __: float) -> Reply:
        return Reply(text="x" * TEXT_BYTES, input_tokens=7, output_tokens=9)

    async with opened({"ask": asking("call_model('a', tier='small')")}) as lab:
        assert "The reply is over the limit" in ((await lab.run("ask", {}, long)).error or "")


COUNTS = """from lab import ModelError, call_model


def ask(own):
    try:
        if own:
            raise ModelError("mine")
        used = call_model("a", tier="small")
    except ModelError as error:
        used = error
    return [used.input_tokens, used.output_tokens]
"""


@pytest.mark.parametrize(
    ("outcome", "counts"),
    [
        (Reply(text="b", input_tokens=7, output_tokens=9), [7, 9]),
        (Reply(text="b"), [None, None]),
        (Reply(text="x" * TEXT_BYTES, input_tokens=7, output_tokens=9), [7, 9]),
        (CallFailed("cut off", Reply(text=None, input_tokens=7, output_tokens=9)), [7, 9]),
        (CallFailed("The provider is down."), [None, None]),
        (CallRefused("The prompt is empty."), [0, 0]),
    ],
    ids=["a reply", "no counts", "too long", "cut off", "no reply", "never sent"],
)
async def test_the_code_receives_the_tokens_of_each_call(
    outcome: Reply | CallFailed, counts: list[int | None], broker: str | None
):
    async def answer(_: ModelCall, __: float) -> Reply:
        if isinstance(outcome, CallFailed):
            raise outcome
        return outcome

    async with opened({"ask": COUNTS}, broker=broker) as lab:
        done = await lab.run("ask", {"own": False}, answer)
        # an error the code raises itself used none
        own = await lab.run("ask", {"own": True}, answer)
    assert (done.output, done.error, own.output) == (counts, None, [0, 0])


async def test_a_reply_returned_whole_goes_on_as_its_fields():
    async with opened({"ask": asking("return [call_model('a', tier='small')]")}) as lab:
        done = await lab.run("ask", {}, upper)
    assert done.output == [{"text": "A!", "input_tokens": 7, "output_tokens": 9}]


async def test_a_call_while_the_code_loads_is_refused(broker: str | None):
    """Loading comes before the request is recorded, and again for each
    operation."""
    code = "from lab import call_model\n\ncall_model('a', tier='small')\n\n\ndef ask():\n    pass\n"
    async with opened({"ask": code, "double": DOUBLE}, broker=broker) as lab:
        assert "not as it loads" in (lab.loaded["ask"].error or "")
        assert (await lab.run("double", {"n": 2})).output == 4


async def test_a_call_from_another_thread_is_refused():
    line = "threading.Thread(target=_call).start(); time.sleep(0.1); return _said"
    code = asking(line) + (
        "\n\n_said = []\n\n\ndef _call():\n    try:\n        call_model('a', tier='small')\n"
        "    except ModelError as error:\n        _said.append(str(error))\n"
    )
    async with opened({"ask": code}) as lab:
        done = await lab.run("ask", {}, upper)
    assert done.output == ["call_model cannot be called from another thread."]


async def test_the_limit_counts_every_part_of_the_code_and_no_wait(broker: str | None):
    async def slowly(call: ModelCall, elapsed_ms: float) -> Reply:
        await asyncio.sleep(0.5)
        return await upper(call, elapsed_ms)

    part = "time.sleep(0.2); call_model('a', tier='small')"
    workers = {"ask": asking(part), "longer": asking(f"{part}; time.sleep(0.25)")}
    async with opened(workers, broker=broker, limit_ms=400) as lab:
        assert (await lab.run("ask", {}, slowly)).error is None
        longer = await lab.run("longer", {}, slowly)
    assert longer.error == "longer ran past its limit of 400 ms."
    assert 400 <= longer.elapsed_ms < 700


async def test_a_loop_of_calls_ends_at_the_operation_s_real_time(
    broker: str | None, monkeypatch: pytest.MonkeyPatch
):
    async def slowly(_: ModelCall, __: float) -> Reply:
        await asyncio.sleep(0.05)
        return Reply(text="")

    monkeypatch.setattr(session, "OPERATION_SECONDS", 0.5)
    code = asking("while True: call_model('a', tier='small')")
    async with opened({"ask": code}, broker=broker) as lab:
        assert "limit of 0.5 seconds of real time" in (
            (await lab.run("ask", {}, slowly)).error or ""
        )


@pytest.mark.parametrize(
    "line",
    [
        "call_model('a', tier='small'); time.sleep(0.05); os._exit(3)",
        "time.sleep(0.05); threading.Timer(0.1, os._exit, [3]).start(); "
        "call_model('a', tier='small')",
    ],
    ids=["after a wait", "during a wait"],
)
async def test_a_crash_leaves_the_waits_out_of_the_code_s_time(line: str, broker: str | None):
    async def slowly(_: ModelCall, __: float) -> Reply:
        await asyncio.sleep(1)
        return Reply(text="")

    async with opened({"ask": asking(line)}, broker=broker) as lab:
        done = await lab.run("ask", {}, slowly)
    assert done.error == "ask ended the session's process: exit 3."
    assert 50 <= done.elapsed_ms < 500


async def test_a_cancel_during_a_wait_ends_the_call_and_the_session():
    ended = asyncio.Event()

    async def never(_: ModelCall, __: float) -> Reply:
        try:
            await asyncio.sleep(60)
        finally:
            ended.set()
        return Reply(text="")

    async with opened({"ask": asking("call_model('a', tier='small')")}) as lab:
        with pytest.raises(TimeoutError):
            async with asyncio.timeout(0.3):
                await lab.run("ask", {}, never)
        assert ended.is_set()
        with pytest.raises(SessionFailed):
            await lab.run("ask", {}, upper)


class Scripted:
    """A sandbox whose worker writes the session's lines itself."""

    def __init__(self, *lines: object) -> None:
        self.left = [json.dumps(line) for line in lines]
        self.sent: list[dict[str, object]] = []

    async def send(self, line: str) -> None:
        self.sent.append(json.loads(line))

    async def receive(self) -> str:
        if not self.left:
            await asyncio.sleep(60)
        return self.left.pop(0)

    async def close(self) -> None:
        pass


def called(prompt: str = "a", elapsed_ms: float = 0) -> dict[str, object]:
    return {"call": {"prompt": prompt, "tier": "small"}, "elapsed_ms": elapsed_ms}


async def scripted(*lines: object) -> tuple[Session, Scripted]:
    channel = Scripted({"ready": True}, {"inputs": []}, *lines)
    lab = Session(channel, 5000)
    await lab.load({"ask": ""})
    return lab, channel


async def test_a_second_call_during_a_wait_stops_the_worker():
    async def slowly(_: ModelCall, __: float) -> Reply:
        await asyncio.sleep(1)
        return Reply(text="")

    lab, _ = await scripted(called(), called())
    assert "went on while it waited" in ((await lab.run("ask", {}, slowly)).error or "")


async def test_the_lab_measures_a_prompt_the_sandbox_let_through():
    lab, channel = await scripted(called("x" * TEXT_BYTES))
    with pytest.raises(TimeoutError):
        async with asyncio.timeout(0.2):
            await lab.run("ask", {}, upper)
    assert "The prompt is over the limit" in str(channel.sent[-1]["failed"])


@pytest.mark.parametrize("line", [called(), {"inputs": [], "output": 1}])
async def test_a_line_of_another_kind_as_the_code_loads_fails_the_session(line: object):
    lab = Session(Scripted({"ready": True}, line), 5000)
    with pytest.raises(SessionFailed, match="unreadable"):
        await lab.load({"ask": ""})


async def test_a_reported_time_never_goes_back_or_past_the_measured_one():
    """It places each step on the lab's clock, and the worker could forge it."""
    code = CodeTime()
    await asyncio.sleep(0.02)
    code.paused(1e9)
    first = code.elapsed_ms
    assert 20 <= first == code.measured_ms
    code.resumed()
    code.paused(0)
    assert code.elapsed_ms == first


async def test_the_operation_s_limit_counts_the_code_it_cuts_off(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(session, "OPERATION_SECONDS", 0.4)
    async with opened({"spin": ENDLESS}) as lab:
        done = await lab.run("spin", {})
    assert "seconds of real time" in (done.error or "")
    assert 300 <= done.elapsed_ms < 700

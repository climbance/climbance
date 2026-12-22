import asyncio
import sys
from collections.abc import Callable

import pytest
from fastapi import FastAPI

from climb.broker import create_app
from climb.broker.container import LAB_ENTRY
from climb.lab import session
from climb.lab.session import Session, SessionFailed, opened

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

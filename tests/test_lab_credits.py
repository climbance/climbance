from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import pytest
from test_lab_calls import ONCE, USER, logged_by, modelled, run
from test_lab_system import built, practising, send

from climb.calls import CallLog, Reply
from climb.calls.ask import recorded
from climb.lab import credits
from climb.lab.credits import afforded, used
from climb.lab.models import CallFailed, CallRefused
from climb.schema.lab import Tier

SMALL = built(
    {"ask": "from lab import call_model\n\n\ndef ask(n):\n"
            "    return call_model(n, tier='small').text\n"},
    "n > ask.n",
    output="ask",
)  # fmt: skip
ENDLESS = built(
    {"ask": "from lab import ModelError, call_model\n\n\ndef ask(n):\n    made = 0\n"
            "    while True:\n        try:\n            call_model(n, tier='small')\n"
            "            made += 1\n        except ModelError as error:\n"
            "            return [made, str(error), error.input_tokens]\n"},
    "n > ask.n",
    output="ask",
)  # fmt: skip


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def spent(database, after: timedelta = timedelta()) -> float:
    with database.connect() as conn:
        return used(conn, USER, datetime.now(UTC) + after)


def counted(into: int | None, out: int | None, text: str | None = "b") -> Reply:
    return Reply(text=text, stop_reason="stop", input_tokens=into, output_tokens=out)


@pytest.mark.parametrize(
    ("system", "outcome", "charge"),
    [
        (SMALL, counted(1000, 0), 1),
        (SMALL, counted(0, 1000), 6),
        (ONCE, counted(1000, 0), 7),
        (ONCE, counted(0, 1000), 20),
        (ONCE, CallFailed("cut off", counted(1000, 1000, None)), 27),
        (ONCE, CallFailed("The provider failed."), 0),
        # 4,000 characters, read as 1,000 tokens
        (ONCE, counted(None, None), 7),
    ],
    ids=["small in", "small out", "large in", "large out", "cut off", "failed", "no counts"],
)
def test_a_call_is_charged_by_its_tier_and_its_tokens(lab, database, system, outcome, charge):
    modelled(lab, outcome)
    run(lab, system, n="x" * 4000)
    assert spent(database) == pytest.approx(charge)


def test_a_loop_without_end_stops_at_the_credits(lab, database, monkeypatch):
    """The last call may pass the limit, and the refused one leaves no trace."""
    monkeypatch.setattr(credits, "ALLOWANCE", 20)
    models = modelled(lab, *[counted(1000, 1000)] * 9)
    done = run(lab, ENDLESS)
    made, said, tokens = done["output"]
    assert (made, tokens) == (3, 0)
    assert "20 credits for 24 hours do not cover this call" in said and "UTC" in said
    assert len(models.prompts) == len(logged_by(database)) == 3
    assert spent(database) == pytest.approx(21)
    # three waits of 5 simulated seconds, and none for the call refused
    (trace,) = done["traces"]
    assert len(trace["calls"]) == 3
    assert done["ended"] - done["started"] < 20


def test_a_call_unfinished_after_a_restart_is_charged_its_input(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        models = modelled(client, counted(9, 9), held=True)
        send(client, ONCE, n="x" * 4000)
        assert models.called.wait(10)
    assert spent(database) == pytest.approx(7)


def test_the_credits_come_back_after_24_hours(lab, database, monkeypatch):
    monkeypatch.setattr(credits, "ALLOWANCE", 5)
    modelled(lab, counted(1000, 1000))
    run(lab, SMALL)
    (call,) = logged_by(database)
    back = call.created_at + timedelta(hours=24)
    with database.connect() as conn:
        with pytest.raises(CallRefused, match=f"{back + timedelta(minutes=1):%Y-%m-%d %H:%M} UTC"):
            afforded(conn, USER, Tier.SMALL, "a", back - timedelta(seconds=1))
        afforded(conn, USER, Tier.SMALL, "a", back)


def test_a_call_starts_only_where_its_input_is_covered(database, monkeypatch):
    monkeypatch.setattr(credits, "ALLOWANCE", 7)
    with database.connect() as conn:
        now = datetime.now(UTC)
        afforded(conn, USER, Tier.LARGE, "x" * 4000, now)
        # no wait would bring enough back, so none is named
        with pytest.raises(CallRefused, match="do not cover this call.$"):
            afforded(conn, USER, Tier.LARGE, "x" * 4004, now)


def test_two_calls_at_once_are_checked_one_after_the_other(database):
    """The second waits for the first one's record, whichever lab sent it."""

    def second() -> None:
        with database.begin() as conn:
            afforded(conn, USER, Tier.SMALL, "x" * 4000, datetime.now(UTC))

    with ThreadPoolExecutor(1) as pool:
        with database.begin() as first:
            afforded(first, USER, Tier.SMALL, "x" * 4000, datetime.now(UTC))
            waiting = pool.submit(second)
            with pytest.raises(TimeoutError):
                waiting.result(timeout=0.3)
        waiting.result(timeout=10)


def test_a_call_of_another_feature_uses_no_credits(lab, database):
    CallLog(database).append(
        recorded(
            model="m", effort="low", pin="p", temperature=None, prompt="a", prompt_hash="h",
            user_id=USER, response="b", input_tokens=10**6, output_tokens=10**6, elapsed_ms=1,
        )
    )  # fmt: skip
    assert spent(database) == 0

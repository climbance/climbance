import asyncio
import threading
import time
from datetime import UTC, datetime

import httpx
import pytest
from fastapi.testclient import TestClient
from helpers import browsing
from sqlalchemy import func, select, text
from sqlalchemy.exc import ProgrammingError
from test_lab_requests import latest, latest_lab, start, told
from test_lab_system import ASKS, built, ended, laid, practising, send, sent

from climb.api import create_app
from climb.api.context import SESSION_COOKIE
from climb.api.spend_figures import spend_figures
from climb.calls import CallLog, ProviderError, Reply
from climb.lab.hosted import MODELS
from climb.lab.models import CallFailed
from climb.lab.table import lab_model_calls
from climb.log import erased, named, opened, whole_log
from climb.schema import Call

USER = "u-4f9c2a"
OTHER = "u-b71e03"
CUT = "The reply was cut off."


@pytest.fixture(autouse=True)
def direct(monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)


class Scripted:
    """Answers each call with the next outcome. With `held`, a reply waits
    until the test lets it go."""

    def __init__(self, *outcomes: Reply | CallFailed, wait: float = 5, held: bool = False) -> None:
        self.outcomes, self.seconds = list(outcomes), wait
        self.prompts: list[str] = []
        self.expected: list[object] = []
        self.called = threading.Event()
        self.let_go = threading.Event()
        if not held:
            self.let_go.set()

    def configuration(self, tier):
        return MODELS[tier].configuration

    def wait(self, tier, prompt) -> float:
        return self.seconds

    async def reply(self, tier, prompt, expects=None) -> Reply:
        self.prompts.append(prompt)
        self.expected.append(expects)
        self.called.set()
        while not self.let_go.is_set():
            await asyncio.sleep(0.01)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, CallFailed):
            raise outcome
        return outcome


def reply(text: str | None, cost: float | None = 0.25, stop: str = "stop") -> Reply:
    return Reply(
        text=text, stop_reason=stop, reasoning="hidden", input_tokens=7, output_tokens=9, cost=cost
    )


ONCE = built(
    {"ask": "from lab import call_model\n\n\ndef run(n):\n"
            "    return call_model(n, tier='large').text\n"},
    "n > ask.n",
    output="ask",
)  # fmt: skip


@pytest.fixture
def lab(database):
    with practising(database, USER) as client:
        yield client


def modelled(client: TestClient, *outcomes: Reply | CallFailed, **given) -> Scripted:
    client.app.state.lab_runs.models = models = Scripted(*outcomes, **given)
    return models


def run(client: TestClient, system=ONCE, client_id: str = "c1", n: str = "a"):
    assert send(client, system, client_id, n=n).status_code == 200
    return ended(client)


def until(client: TestClient, ready):
    deadline = time.monotonic() + 10
    while not ready(read := latest(client).json()):
        assert time.monotonic() < deadline, read
        time.sleep(0.01)
    return read


def opened_call(client: TestClient, request, call):
    path = f"/api/labs/{latest_lab(client)}/requests/{request['id']}/calls/{call['id']}"
    return client.get(path)


def texts(client: TestClient, request, call):
    """The two texts, the real wait told exactly where a reply came."""
    read = opened_call(client, request, call).json()
    seconds = read.pop("real_seconds")
    assert (seconds is not None) == (call["state"] in ("answered", "failed"))
    return read


def logged_by(database, user_id: str = USER) -> list[Call]:
    return [each for each in CallLog(database).all() if each.user_id == user_id]


def rows(database, table) -> int:
    with database.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_a_reopened_request_shows_its_calls_and_calls_no_model(lab, database):
    models = modelled(lab, reply("b"), reply("c", cost=0.5))
    done = run(lab, ASKS)

    first, second = done["traces"][0]["calls"]
    assert [(each["tier"], each["model"], each["state"]) for each in (first, second)] == [
        ("small", "openai/gpt-oss-120b", "answered"),
        ("large", "mistralai/mistral-5-flash", "answered"),
    ]
    assert first["due"] - first["sent"] == pytest.approx(5) and first["due"] <= second["sent"]
    assert (first["input_tokens"], first["output_tokens"]) == (7, 9)
    assert done["output"] == "c"
    assert texts(lab, done, first) == {"prompt": "a", "expects": None, "reply": "b"}
    assert texts(lab, done, second) == {"prompt": "b", "expects": None, "reply": "c"}
    # the whole request goes to the page at each change, so it holds no text
    assert "prompt" not in first and "reply" not in first
    # the lab shows tokens, and the spend page alone shows dollars
    assert "cost" not in first and "cost" not in done

    with practising(database, USER) as another:
        assert latest(another).json() == done
    assert sent(lab).json() == done
    assert models.prompts == ["a", "b"]


def test_a_lab_s_call_joins_the_call_log(lab, database):
    """The prompt whole and alone, and none of the model's reasoning."""
    modelled(lab, reply("b"))
    run(lab)
    (call,) = logged_by(database)
    assert (call.prompt, call.response, call.error, call.reasoning) == ("a", "b", None, None)
    assert (call.user_id, call.pin, call.temperature, call.effort) == (
        USER, "mistral/zdr", None, "low",
    )  # fmt: skip
    assert call.elapsed_ms is not None
    read = spend_figures(database, datetime.now(UTC))
    assert [(one.part, one.calls, one.cost) for one in read.spend] == [("lab · large", 1, 0.25)]


@pytest.mark.parametrize("text", ["half an ans", None])
def test_a_reply_the_code_never_got_keeps_its_usage(lab, database, text):
    modelled(lab, CallFailed(CUT, reply(text, stop="length")))
    done = run(lab)
    (call,) = done["traces"][0]["calls"]

    assert done["state"] == "failed" and CUT in done["error"]
    assert (call["state"], call["error"], call["output_tokens"]) == ("failed", CUT, 9)
    assert texts(lab, done, call) == {"prompt": "a", "expects": None, "reply": text}
    (logged,) = logged_by(database)
    assert (logged.stop_reason, logged.error) == ("length", None if text else CUT)
    assert logged.cost == 0.25


def test_a_call_that_brought_nothing_has_an_unknown_usage(lab, database):
    """And the provider's words stay out of both records."""
    failure = CallFailed("The provider failed.")
    failure.__cause__ = ProviderError("account a-17", 502)
    modelled(lab, failure)
    done = run(lab)
    (call,) = done["traces"][0]["calls"]

    assert (call["input_tokens"], call["output_tokens"]) == (None, None)
    (logged,) = logged_by(database)
    assert (logged.error, logged.cost) == ("The provider failed.", None)
    assert "a-17" not in whole_log(database, USER).model_dump_json()


def test_a_cancelled_call_finishes_after_its_request(lab, database):
    models = modelled(lab, reply("b"), held=True)
    asked = send(lab, ONCE, n="a").json()
    assert models.called.wait(10)
    path = f"/api/labs/{latest_lab(lab)}/requests/{asked['id']}/cancel"
    done = lab.post(path, json={}).json()
    (call,) = done["traces"][0]["calls"]
    assert (done["state"], call["state"]) == ("cancelled", "unanswered")
    assert call["output_tokens"] is None

    models.let_go.set()
    later = until(lab, lambda read: read["traces"][0]["calls"][0]["output_tokens"])
    (call,) = later["traces"][0]["calls"]
    assert (later["state"], later["ended"]) == ("cancelled", done["ended"])
    assert (call["state"], call["output_tokens"]) == ("unanswered", 9)
    # the code never had this reply
    assert texts(lab, later, call) == {"prompt": "a", "expects": None, "reply": None}
    assert logged_by(database)[0].response == "b"


def test_a_call_the_code_made_ahead_of_the_clock_waits_to_be_shown(lab):
    """Two early replies leave the clock in the first call's wait."""
    lab.app.state.lab_runs.pace = 20
    models = modelled(lab, reply("b"), reply("c"), wait=1000)
    asked = send(lab, ASKS, n="a").json()
    read = until(lab, lambda read: len(models.prompts) == 2 and read["traces"][0]["calls"])

    (call,) = read["traces"][0]["calls"]
    assert (call["state"], call["output_tokens"]) == ("waiting", None)
    assert texts(lab, read, call) == {"prompt": "a", "expects": None, "reply": None}

    path = f"/api/labs/{latest_lab(lab)}/requests/{asked['id']}/cancel"
    done = lab.post(path, json={}).json()
    assert len(done["traces"][0]["calls"]) == 1


def test_a_restart_during_a_call_leaves_it_unfinished(database):
    with practising(database, USER) as client:
        models = modelled(client, reply("b"), held=True)
        send(client, ONCE, n="a")
        assert models.called.wait(10)
    with practising(database, USER) as client:
        read = latest(client).json()
        assert read["state"] == "interrupted"
        assert sent(client, "c1").json()["id"] == read["id"]
    (call,) = logged_by(database)
    assert (call.prompt, call.response, call.error, call.cost) == ("a", None, None, None)


def test_the_calls_join_the_export_and_the_erasure(lab, database):
    modelled(lab, reply("b"), reply("c"))
    run(lab, ASKS)
    with practising(database, OTHER) as other:
        modelled(other, reply("b"))
        kept = run(other)

    read = whole_log(database, USER)
    (request,) = read.lab_requests
    assert [each.call_id for each in request.model_calls] == [each.id for each in read.calls]
    left = erased(database, USER)
    assert (left["lab_model_calls"], left["calls"]) == (2, 2)
    assert latest(browsing(database, OTHER)).json() == kept


def test_an_account_erased_during_a_call_keeps_nothing_of_it(lab, database):
    models = modelled(lab, reply("b"), held=True)
    send(lab, ONCE, n="a")
    assert models.called.wait(10)
    erased(database, USER)
    models.let_go.set()
    deadline = time.monotonic() + 10
    while lab.app.state.lab_runs._live and time.monotonic() < deadline:
        time.sleep(0.01)
    assert not lab.app.state.lab_runs._live
    assert logged_by(database) == [] and rows(database, lab_model_calls) == 0


def test_a_text_the_database_refuses_is_recorded_readable(lab):
    code = ONCE.workers["ask"].replace("(n, ", "('x\\0y', ")
    modelled(lab, reply("p\0q"))
    done = run(lab, built({"ask": code}, "n > ask.n", output="ask"))
    assert done["output"] == "p\0q"
    (call,) = done["traces"][0]["calls"]
    assert texts(lab, done, call) == {"prompt": "x\\0y", "expects": None, "reply": "p\\0q"}


def test_an_empty_prompt_is_refused_unsent(lab, database):
    models = modelled(lab)
    done = run(lab, n="")
    assert "The prompt is empty." in done["error"]
    assert models.prompts == logged_by(database) == []


def test_a_call_is_read_by_its_owner_and_through_its_own_request(lab, database):
    modelled(lab, reply("b"), reply("c"))
    first, second = run(lab), run(lab, client_id="c2")
    (call,) = first["traces"][0]["calls"]
    assert opened_call(lab, second, call).status_code == 404
    path = f"/api/labs/{latest_lab(lab)}/requests/{first['id']}/calls/{call['id']}"
    assert browsing(database, OTHER).get(path).status_code == 404


@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE calls SET cost = 0",
        "UPDATE lab_model_calls SET state = 'unanswered'",
    ],
)
def test_a_finished_call_is_changed_no_more(lab, database, statement):
    modelled(lab, reply("b"))
    run(lab)
    with pytest.raises(ProgrammingError, match="is completed once"), database.begin() as conn:
        conn.execute(text(statement))


@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE calls SET prompt = 'another', response = 'b'",
        "UPDATE lab_model_calls SET due = due + 1",
        "DELETE FROM lab_model_calls",
    ],
)
def test_an_unfinished_call_takes_its_outcome_alone(database, statement):
    with practising(database, USER) as client:
        models = modelled(client, reply("b"), held=True)
        send(client, ONCE, n="a")
        assert models.called.wait(10)
    with pytest.raises(ProgrammingError, match="refused"), database.begin() as conn:
        conn.execute(text(statement))


def test_a_page_watching_is_told_as_a_call_is_sent_and_as_its_reply_is_due(database, serve):
    """The clock alone moves at those moments, since the code has run."""
    named(database, USER)
    app = create_app(database, features=["lab"])
    app.state.lab_runs.pace = 100
    app.state.lab_runs.models = Scripted(reply("b"), reply("c"), wait=60)
    base, cookies = serve(app), {SESSION_COOKIE: opened(database, USER)}
    with httpx.Client(base_url=base, cookies=cookies, timeout=10) as client:
        with browsing(database, USER) as direct:
            laid(direct, ASKS, n="a")
        with client.stream("GET", f"/api/labs/{latest_lab(client)}/changes") as stream:
            changes = told(stream)
            assert next(changes) is None
            start(client)
            seen = []
            for each in changes:
                states = [call["state"] for trace in each["traces"] for call in trace["calls"]]
                if states not in seen:
                    seen.append(states)
                if each["state"] != "running":
                    break
    assert seen[:2] == [[], ["waiting"]]
    assert ["answered", "waiting"] in seen and seen[-1] == ["answered", "answered"]


def test_the_code_reads_the_tokens_the_page_shows(lab, database):
    """A reply cut off is counted too, though the code never got it."""
    counting = built(
        {"ask": "from lab import ModelError, call_model\n\n\ndef run(n):\n"
                "    reply = call_model(n, tier='small')\n"
                "    try:\n        call_model(n, tier='large')\n"
                "    except ModelError as error:\n"
                "        both = reply, error\n"
                "        return [[each.input_tokens, each.output_tokens] for each in both]\n"},
        "n > ask.n",
        output="ask",
    )  # fmt: skip
    modelled(lab, reply("b"), CallFailed(CUT, reply(None, stop="length")))
    done = run(lab, counting)
    calls = done["traces"][0]["calls"]
    assert done["output"] == [[7, 9], [7, 9]]
    assert done["output"] == [[each["input_tokens"], each["output_tokens"]] for each in calls]

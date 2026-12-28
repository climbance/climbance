import json
from datetime import UTC, datetime

import pytest
from test_lab_calls import USER, logged_by, modelled, opened_call, run
from test_lab_hosted import Provider, Rejected
from test_lab_system import built, practising

from climb.calls import Reply
from climb.calls.openrouter import AsyncOpenRouter
from climb.lab.credits import used
from climb.lab.hosted import HostedModels
from climb.lab.models import CallFailed, CallRefused, ModelCall, json_fault
from climb.lab.session import opened
from climb.schema.lab import Tier

HEAD = """from typing import Literal

from pydantic import BaseModel

from lab import ModelError, call_model


class Finding(BaseModel):
    kind: Literal["printed", "handwritten"]
    count: int


class Findings(BaseModel):
    findings: list[Finding]


class Topic(BaseModel):
    title: str
    parts: list["Topic"]


"""
GOOD = '{"findings": [{"kind": "printed", "count": 81}]}'
BAD = '{"findings": [{"kind": "printed", "count": "many"}, {"kind": "typed", "count": 1}]}'


def asking(line: str) -> str:
    return f"{HEAD}def run(n):\n    try:\n        {line}\n    except ModelError as error:\n" + (
        "        return [str(error), error.text, error.input_tokens]\n"
    )


def system(line: str):
    return built({"ask": asking(line)}, "n > ask.n", output="ask")


FOR_CLASS = "return call_model(n, tier='small', json=Findings).data"


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def replied(text: str | None, stop: str = "stop") -> Reply:
    return Reply(text=text, stop_reason=stop, input_tokens=7, output_tokens=9)


@pytest.mark.parametrize(
    ("line", "text", "output"),
    [
        (FOR_CLASS, GOOD, json.loads(GOOD)),
        ("return call_model(n, tier='small', json=Findings).data.findings[0].count", GOOD, 81),
        ("return call_model(n, tier='small', json=True).data['a']", '{"a": [1]}', [1]),
        (
            "return call_model(n, tier='small', json=Findings)",
            GOOD,
            {"text": GOOD, "input_tokens": 7, "output_tokens": 9, "data": json.loads(GOOD)},
        ),
        ("return call_model(n, tier='small', json=False).data", GOOD, None),
        (
            "return call_model(n, tier='small')",
            "b",
            {"text": "b", "input_tokens": 7, "output_tokens": 9},
        ),
    ],
    ids=["an object", "its fields", "any", "the reply whole", "off", "text whole"],
)
def test_the_code_reads_the_json_it_asked_for(lab, line, text, output):
    modelled(lab, replied(text))
    done = run(lab, system(line))
    assert (done["error"], done["output"]) == (None, output)
    assert done["traces"][0]["calls"][0]["state"] == "answered"


@pytest.mark.parametrize(
    ("line", "text", "said"),
    [
        (
            FOR_CLASS,
            BAD,
            "The reply does not match Findings. findings.0.count: Input should be a valid "
            "integer, unable to parse string as an integer; findings.1.kind: Input should be "
            "'printed' or 'handwritten'.",
        ),
        (FOR_CLASS, "{}", "The reply does not match Findings. findings: Field required."),
        (FOR_CLASS, "Sure!", "Expected JSON, received text."),
        (FOR_CLASS.replace("Findings", "True"), "Sure!", "Expected JSON, received text."),
        (
            FOR_CLASS.replace("Findings", "True"),
            '{"a": NaN}',
            "The reply is not valid JSON: NaN is no JSON value.",
        ),
    ],
)
def test_a_reply_that_does_not_match_fails_the_call(lab, database, line, text, said):
    """In the code and on the page alike, and the reply stays readable."""
    modelled(lab, replied(text))
    done = run(lab, system(line))
    assert done["output"] == [said, text, 7]
    (call,) = done["traces"][0]["calls"]
    assert (call["state"], call["error"], call["output_tokens"]) == ("failed", said, 9)
    assert opened_call(lab, done, call).json()["reply"] == text
    assert logged_by(database)[0].response == text


def test_a_reply_cut_off_says_so_and_not_that_it_is_no_json(lab):
    modelled(lab, CallFailed("cut off", replied('{"findi', "length")))
    done = run(lab, system(FOR_CLASS))
    assert done["output"] == ["cut off", '{"findi', 7]


def test_an_opened_call_shows_the_json_it_asked_for(lab, database):
    line = "return [call_model(n, tier='small', json=each).text for each in (Findings, True, None)]"
    models = modelled(lab, replied(GOOD), replied("{}"), replied("b"))
    done = run(lab, system(line))
    calls = done["traces"][0]["calls"]
    shown = [opened_call(lab, done, each).json()["expects"] for each in calls]
    assert shown == models.expected
    assert shown[0]["properties"]["findings"]["type"] == "array" and shown[1:] == [True, None]
    assert "expects" not in calls[0]


def test_two_calls_in_a_row_each_keep_their_own_check(lab):
    """The first one's mismatch is caught, and the second one matches."""
    line = (
        "made = []\n        for _ in range(2):\n            try:\n"
        "                made.append(call_model(n, tier='small', json=Findings).data)\n"
        "            except ModelError:\n                pass\n        return made"
    )
    modelled(lab, replied("{}"), replied(GOOD))
    done = run(lab, system(line))
    assert done["output"] == [json.loads(GOOD)]
    assert [each["state"] for each in done["traces"][0]["calls"]] == ["failed", "answered"]


def test_code_that_stops_during_the_check_received_the_reply(lab):
    line = "return call_model(n, tier='small', json=Odd).data"
    odd = "class Odd(Finding):\n    def model_post_init(self, _):\n        raise KeyError('odd')\n"
    code = asking(line).replace("def run", f"{odd}\n\ndef run")
    modelled(lab, replied('{"kind": "printed", "count": 1}'))
    done = run(lab, built({"ask": code}, "n > ask.n", output="ask"))
    assert "KeyError: 'odd'" in done["error"]
    assert done["traces"][0]["calls"][0]["state"] == "answered"


def test_a_schema_is_charged_as_input_until_the_tokens_are_known(lab, database):
    models = modelled(lab, Reply(text=GOOD, stop_reason="stop"))
    run(lab, system(FOR_CLASS))
    with database.connect() as conn:
        spent = used(conn, USER, datetime.now(UTC))
    assert spent == pytest.approx((1 + len(json.dumps(models.expected[0]))) / 4000)


@pytest.mark.parametrize(
    ("given", "said"),
    [
        ("{'type': 'object'}", "Describe the reply as a class, not as a schema."),
        ("Finding(kind='printed', count=1)", "json takes True or a Pydantic class."),
        ("int", "json takes True or a Pydantic class."),
    ],
)
async def test_anything_but_true_and_a_class_is_refused_unsent(given: str, said: str):
    async with opened({"ask": asking(f"call_model(n, tier='small', json={given})")}) as lab:
        assert said in ((await lab.run("ask", {"n": "a"})).error or "")


async def test_a_class_the_store_would_refuse_is_refused_unsent():
    code = asking("call_model(n, tier='small', json=Null)").replace(
        "def run", 'class Null(BaseModel):\n    """a\\0b"""\n\n\ndef run'
    )

    async def answer(_: ModelCall, __: float) -> Reply:
        raise AssertionError

    async with opened({"ask": code}) as lab:
        done = await lab.run("ask", {"n": "a"}, answer)
    assert isinstance(done.output, list) and "null character" in str(done.output[0])


async def test_a_class_that_contains_itself_has_no_reference_at_the_top():
    asked: list[object] = []

    async def answer(call: ModelCall, _: float) -> Reply:
        asked.append(call.expects)
        raise CallRefused("enough")

    async with opened({"ask": asking("call_model(n, tier='small', json=Topic)")}) as lab:
        await lab.run("ask", {"n": "a"}, answer)
    (schema,) = asked
    assert isinstance(schema, dict) and "$ref" not in schema
    assert schema["type"] == "object" and "Topic" in schema["$defs"]


async def test_the_provider_is_asked_for_the_json():
    provider = Provider(Reply(text="{}"), Reply(text="{}"))
    await HostedModels(provider).reply(Tier.SMALL, "a", True)
    await HostedModels(provider).reply(Tier.SMALL, "a", {"type": "object"})
    any_json, schema = provider.asked
    assert any_json["json_object"] is True and "schema" not in any_json
    assert (schema["schema"], schema["name"]) == ({"type": "object"}, "reply")


async def test_a_class_the_provider_refuses_is_no_passing_fault():
    with pytest.raises(CallFailed, match="refused the class for the reply"):
        await HostedModels(Provider(Rejected(400))).reply(Tier.LARGE, "a", {"type": "object"})


@pytest.mark.parametrize(
    ("asked", "sent"),
    [
        ({"json_object": True}, {"type": "json_object"}),
        (
            {"schema": {"type": "object"}, "name": "reply"},
            {
                "type": "json_schema",
                "json_schema": {"name": "reply", "strict": True, "schema": {"type": "object"}},
            },
        ),
        ({}, None),
    ],
)
async def test_the_request_carries_the_format(asked, sent):
    seen = {}

    class Router(AsyncOpenRouter):
        async def send(self, *, pin, model, **request):
            seen.update(request)
            return Reply(text="{}")

    await Router(None)(system=None, content="a", model="m", effort="low", pin="p", **asked)
    assert seen.get("response_format") == sent


def test_json_nested_too_deep_is_a_fault_and_no_crash():
    assert "nested too deep" in (json_fault("[" * 500_000) or "")

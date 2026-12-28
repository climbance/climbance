import io
import json
from typing import Any

import pytest

from climb.lab import entry

FAILS = "def run(items):\n    return _head(items)\n\n\ndef _head(items):\n    return items[0]\n"


def served(workers: dict[str, str], *asked: tuple[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """What the entry process answers, a line at a time."""
    header = {"workers": workers, "limit_ms": 200}
    operations = [{"worker": worker, "inputs": inputs} for worker, inputs in asked]
    into = io.StringIO("".join(json.dumps(line) + "\n" for line in [header, *operations]))
    out = io.StringIO()
    entry.serve(into, out)
    return [json.loads(line) for line in out.getvalue().splitlines()]


def test_the_session_answers_a_line_for_its_start_each_worker_and_each_operation():
    ready, first, broken, output, error = served(
        {"first": FAILS, "broken": "x = 1\n"}, ("first", {"items": [7]}), ("first", {"items": []})
    )
    assert ready == {"ready": True}
    assert first == {"inputs": ["items"], "optional": []}
    assert "needs a function called run" in broken["error"]
    assert output["output"] == 7 and output["elapsed_ms"] >= 0
    assert "output" not in error


def test_an_error_shows_the_worker_s_own_lines_and_no_other():
    """The entry process's frames name no line the learner wrote."""
    *_, answer = served({"first": FAILS}, ("first", {"items": []}))
    assert 'File "<first>", line 6, in _head\n    return items[0]' in answer["error"]
    assert answer["error"].count("File ") == 2


@pytest.mark.parametrize("header", ["*parts", "**options"])
def test_a_variadic_parameter_is_no_named_input(header: str):
    _, loaded = served({"f": f"def run(a, {header}):\n    pass\n"})
    assert loaded == {"inputs": ["a"], "optional": []}


def test_an_input_with_a_default_is_optional():
    _, loaded = served({"f": "def run(a, b=None, *, c, d=1):\n    pass\n"})
    assert loaded == {"inputs": ["a", "b", "c", "d"], "optional": ["b", "d"]}


@pytest.mark.parametrize(
    ("output", "said"),
    [
        ("{1}", "cannot be sent as JSON"),
        ("float('inf')", "cannot be sent as JSON"),
        ("'x' * (2 << 20)", "over the limit"),
    ],
)
def test_an_output_that_cannot_be_sent_is_the_operation_s_error(output: str, said: str):
    *_, answer = served({"f": f"def run():\n    return {output}\n"}, ("f", {}))
    assert said in answer["error"]


def test_an_operation_past_the_limit_is_interrupted_though_it_catches_exceptions():
    code = (
        "def run():\n    while True:\n        try:\n            while True:\n"
        "                pass\n        except Exception:\n            pass\n"
    )
    *_, answer = served({"f": code}, ("f", {}))
    assert answer["error"] == "f ran past its limit of 200 ms."
    assert answer["elapsed_ms"] >= 200


def test_an_error_that_cannot_be_printed_still_names_its_kind():
    code = (
        "class Silent(Exception):\n    @property\n    def __notes__(self):\n"
        "        raise ValueError\n\n\ndef run():\n    raise Silent\n"
    )
    *_, answer = served({"f": code}, ("f", {}))
    assert "Silent" in answer["error"]


def test_a_dataclass_in_a_worker_finds_its_module():
    """`dataclasses` looks a class's module up in `sys.modules`."""
    code = (
        "from __future__ import annotations\nfrom dataclasses import asdict, dataclass\n\n\n"
        "@dataclass\nclass Passage:\n    text: str\n\n\n"
        "def run(text):\n    return asdict(Passage(text))\n"
    )
    *_, answer = served({"f": code}, ("f", {"text": "a"}))
    assert answer["output"] == {"text": "a"}


ASKS = """from pydantic import BaseModel

from lab import ModelError, call_model


class Tree(BaseModel):
    size: int
    parts: list["Tree"] = []


def run(form):
    form = {"class": Tree, "any": True, "off": False, "dict": {}}[form]
    try:
        return call_model("a", tier="small", json=form)
    except ModelError as error:
        return [str(error), error.text, error.output_tokens]
"""


def asked(form: str, **answer: object) -> list[dict[str, Any]]:
    """The lines of one operation whose call to a model gets `answer`."""
    header = {"workers": {"f": ASKS}, "limit_ms": 2000}
    reply = {"input_tokens": 1, "output_tokens": 2} | answer
    lines = [header, {"worker": "f", "inputs": {"form": form}}, reply]
    out = io.StringIO()
    entry.serve(io.StringIO("".join(json.dumps(line) + "\n" for line in lines)), out)
    return [json.loads(line) for line in out.getvalue().splitlines()][2:]


def test_a_class_is_sent_as_its_schema_and_its_reply_is_checked():
    """A class that contains itself keeps no reference at the top."""
    call, checked, done = asked("class", text='{"size": 3}')
    schema = call["call"]["expects"]
    assert "$ref" not in schema and schema["required"] == ["size"]
    assert checked["checked"] is None
    assert done["output"]["data"] == {"size": 3, "parts": []}


def test_a_mismatch_names_its_first_five_fields():
    text = json.dumps({"size": 1, "parts": [{}] * 7})
    _, checked, done = asked("class", text=text)
    assert checked["checked"].startswith("The reply does not match Tree. parts.0.size: Field")
    assert checked["checked"].endswith("parts.4.size: Field required. And 2 more.")
    assert done["output"] == [checked["checked"], text, 2]


@pytest.mark.parametrize(
    ("form", "expects", "more"), [("any", True, {"data": {"size": 3}}), ("off", None, {})]
)
def test_a_reply_checked_against_no_class_sends_no_check(form, expects, more):
    call, done = asked(form, text='{"size": 3}')
    assert call["call"]["expects"] is expects
    assert done["output"] == {"text": '{"size": 3}', "input_tokens": 1, "output_tokens": 2} | more


def test_a_failed_call_carries_the_text_that_came():
    _, done = asked("class", text="half", failed="cut off")
    assert done["output"] == ["cut off", "half", 2]


def test_a_schema_written_as_a_dict_is_refused():
    *_, done = served({"f": ASKS}, ("f", {"form": "dict"}))
    assert "Describe the reply as a class, not as a schema." in done["error"]

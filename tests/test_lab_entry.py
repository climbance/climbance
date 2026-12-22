import io
import json
from typing import Any

import pytest

from climb.lab import entry

FAILS = "def first(items):\n    return _head(items)\n\n\ndef _head(items):\n    return items[0]\n"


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
    assert "this code has none" in broken["error"]
    assert output["output"] == 7 and output["elapsed_ms"] >= 0
    assert "output" not in error


def test_an_error_shows_the_worker_s_own_lines_and_no_other():
    """The entry process's frames name no line the learner wrote."""
    *_, answer = served({"first": FAILS}, ("first", {"items": []}))
    assert 'File "<first>", line 6, in _head\n    return items[0]' in answer["error"]
    assert answer["error"].count("File ") == 2


@pytest.mark.parametrize("header", ["*parts", "**options"])
def test_a_variadic_parameter_is_no_named_input(header: str):
    _, loaded = served({"f": f"def f(a, {header}):\n    pass\n"})
    assert loaded == {"inputs": ["a"], "optional": []}


def test_an_input_with_a_default_is_optional():
    _, loaded = served({"f": "def f(a, b=None, *, c, d=1):\n    pass\n"})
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
    *_, answer = served({"f": f"def f():\n    return {output}\n"}, ("f", {}))
    assert said in answer["error"]


def test_an_operation_past_the_limit_is_interrupted_though_it_catches_exceptions():
    code = (
        "def f():\n    while True:\n        try:\n            while True:\n"
        "                pass\n        except Exception:\n            pass\n"
    )
    *_, answer = served({"f": code}, ("f", {}))
    assert answer["error"] == "f ran past its limit of 200 ms."
    assert answer["elapsed_ms"] >= 200


def test_an_error_that_cannot_be_printed_still_names_its_kind():
    code = (
        "class Silent(Exception):\n    @property\n    def __notes__(self):\n"
        "        raise ValueError\n\n\ndef f():\n    raise Silent\n"
    )
    *_, answer = served({"f": code}, ("f", {}))
    assert "Silent" in answer["error"]


def test_a_dataclass_in_a_worker_finds_its_module():
    """`dataclasses` looks a class's module up in `sys.modules`."""
    code = (
        "from __future__ import annotations\nfrom dataclasses import asdict, dataclass\n\n\n"
        "@dataclass\nclass Passage:\n    text: str\n\n\n"
        "def f(text):\n    return asdict(Passage(text))\n"
    )
    *_, answer = served({"f": code}, ("f", {"text": "a"}))
    assert answer["output"] == {"text": "a"}

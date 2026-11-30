import json
import re
from pathlib import Path

import pytest
from climb_harness import (
    AITask,
    Answer,
    Generated,
    Grading,
    Launch,
    grade,
    launch_locally,
    load_task,
)
from climb_harness.extraction import counts, outcomes, read_answer
from climb_harness.metrics import metric
from climb_harness.task import CaseSet

HERE = Path(__file__).parent / "extraction"
MONTHS = "January February March April May June July August September October November December"


class Reader:
    """A stand-in for the hosted model: it reads a document the way a model
    does, and guesses a field it cannot find unless told to answer null. It
    guesses a missing vendor whatever it is told."""

    def __call__(self, request: str) -> Generated:
        prompt = json.loads(request)["prompt"]
        careful = "Use null" in prompt
        found = re.search(r"<document>\n(.*)\n</document>", prompt, re.S)
        document = found.group(1) if found else prompt.split("Document:\n", 1)[1]
        answer = {
            "vendor": self.find(r"from (.+?) for", document) or "Acme Supplies",
            "total": self.total(document),
            "due": self.due(document, careful),
            "currency": self.find(r"\b(EUR|USD|GBP)\b", document) or (None if careful else "USD"),
        }
        return Generated(json.dumps(answer), tokens=len(prompt.split()))

    @staticmethod
    def find(pattern: str, document: str) -> str | None:
        found = re.search(pattern, document)
        return found.group(1) if found else None

    def total(self, document: str) -> float | None:
        written = self.find(r" for ([\d,]+(?:\.\d+)?)", document)
        return float(written.replace(",", "")) if written else None

    def due(self, document: str, careful: bool) -> str | None:
        if iso := self.find(r"due (\d{4}-\d{2}-\d{2})", document):
            return iso
        if written := re.search(r"due (\d+) (\w+) (\d{4})", document):
            day, month, year = written.groups()
            if not careful:
                return written.group(0)[4:]
            return f"{year}-{MONTHS.split().index(month) + 1:02d}-{int(day):02d}"
        return None if careful else "2026-01-01"


@pytest.fixture(scope="module")
def task() -> AITask:
    return load_task(HERE / "task.json")


def component(name: str) -> str:
    return (HERE / f"{name}.py").read_text()


def graded(
    task: AITask,
    name: str,
    which: CaseSet = "hidden",
    *,
    ablate: bool = False,
    launch: Launch = launch_locally,
) -> Grading:
    return grade(task, component(name), which, generator=Reader(), ablate=ablate, launch=launch)


def keyed(*values: object) -> tuple[str, ...]:
    return tuple(json.dumps(value) for value in values)


SCHEMA = load_task(HERE / "task.json").schema


def test_a_wrong_value_is_a_false_positive_and_a_false_negative():
    """A stated field answered wrongly costs precision and recall both."""
    found = outcomes(SCHEMA, keyed("X", 2, None, "EUR"), keyed("Y", 2, None, "EUR"))
    assert found == ("wrong", "hit", "absent", "hit")
    assert counts(found) == (2, 1, 1)


def test_an_absent_field_answered_absent_counts_in_neither():
    """`None` on every field would otherwise score on half-empty documents."""
    field_f1 = metric("field_f1", schema=SCHEMA)
    assert field_f1(keyed("Y", None, None, None), keyed("Y", 2, None, None)) == pytest.approx(2 / 3)
    assert field_f1(keyed("Y", 2, "2026-01-01", None), keyed("Y", 2, None, None)) == 0.8


def test_equality_follows_the_field_s_type():
    """Case and spacing do not matter in a string, nor 3 against 3.0."""
    answer = keyed("  orrin   GLASSWORKS", 88.0, "2026-05-02", "GBP")
    assert set(outcomes(SCHEMA, answer, keyed("Orrin Glassworks", 88, "2026-05-02", "GBP"))) == {
        "hit"
    }


@pytest.mark.parametrize(
    ("raw", "reason"),
    [
        (["Fenwick"], "not a dict"),
        ({"vendor": "F", "total": 1, "due": None}, "fields missing"),
        ({"vendor": "F", "total": 1, "due": None, "currency": None, "notes": ""}, "lacks"),
        ({"vendor": "F", "total": True, "due": None, "currency": None}, "total: not a number"),
        ({"vendor": "F", "total": 1, "due": "2026-02-30", "currency": None}, "due"),
        ({"vendor": "F", "total": 1, "due": "11 Feb 2026", "currency": None}, "YYYY-MM-DD"),
        ({"vendor": "F", "total": 1, "due": None, "currency": "JPY"}, "not one of"),
    ],
)
def test_an_answer_outside_the_schema_is_refused_with_its_reason(raw, reason):
    """The harness checks the shape, outside the sandbox, and says why."""
    answer, outside = read_answer(SCHEMA, raw)
    assert answer == () and reason in (outside or "")


def test_an_answer_outside_the_schema_misses_every_stated_field():
    """An empty answer is a false negative on each field the document states."""
    assert outcomes(SCHEMA, (), keyed("Y", 2, None, "EUR")) == (
        "missed",
        "missed",
        "absent",
        "missed",
    )


def test_a_key_must_name_every_field_and_state_one(task):
    """A short key could not be scored, and an empty one leaves F1 undefined."""
    case = task.cases[0]
    for expected in (keyed("Y", 2), keyed(None, None, None, None)):
        broken = type(case)(**{**case.__dict__, "expected": expected})
        with pytest.raises(ValueError, match="key names every field|states no field"):
            AITask(**{**task.__dict__, "cases": (broken,)})


def test_an_extraction_task_serves_no_documents(task):
    """A hidden document must not be served, so each one is a case's input."""
    with pytest.raises(ValueError, match="cases' inputs"):
        AITask(**{**task.__dict__, "documents": ({"id": "d", "text": "t"},)})


def test_the_reference_passes_the_hidden_set(task):
    """Told to answer null and checked by `verify`, it fills every field."""
    result = graded(task, "reference")
    assert (result.passed, result.score, result.under_floor) == (True, 1.0, ())
    assert (result.precision, result.recall, result.schema_valid) == (1.0, 1.0, 1.0)


def test_the_baseline_fails_the_absent_and_normalised_floors(task):
    """It guesses the fields a document leaves out, and copies dates."""
    result = graded(task, "baseline")
    assert not result.passed
    assert result.under_floor == ("absent", "normalised")
    assert result.score == pytest.approx((3 + 6 / 7 + 6 / 7 + 4 / 6) / 8)
    assert (result.precision, result.recall) == (20 / 24, 20 / 28)
    assert result.schema_valid == 0.75


def test_a_visible_grading_reports_each_field_and_each_case(task):
    """The learner sees each field's precision and recall, and each case."""
    result = graded(task, "baseline", "visible")
    assert result.cases is not None
    assert [(c.id, c.outcomes) for c in result.cases] == [
        ("v1", ("hit", "hit", "hit", "hit")),
        ("v2", ("hit", "hit", "extra", "hit")),
        ("v3", ("missed", "missed", "missed", "missed")),
    ]
    assert "outside the schema: due" in (result.cases[2].error or "")
    assert (result.cases[1].precision, result.cases[1].recall) == (0.75, 1.0)
    assert result.field_scores == {
        "vendor": (1.0, 2 / 3),
        "total": (1.0, 2 / 3),
        "due": (0.5, 1 / 2),
        "currency": (1.0, 2 / 3),
    }


def test_a_hidden_grading_names_no_field_and_no_case(task):
    """Per-field hidden scores would let a learner fit the set by trial."""
    result = graded(task, "baseline")
    assert (result.cases, result.field_scores) == (None, None)


def test_removing_verify_lets_a_guessed_vendor_through(task):
    """Without the reference's `verify`, the guessed vendor counts."""
    result = graded(task, "reference", ablate=True)
    (removed,) = result.ablations
    assert removed.stage == "verify"
    assert removed.score == pytest.approx((7 + 6 / 7) / 8)


def test_the_gateway_offers_extraction_generate_alone(task):
    """The budget counts tokens alone, so `embed` is refused."""
    code = component("reference") + (
        "\n_extract = extract\n"
        "def extract(document):\n"
        "    gateway.embed([document])\n"
        "    return _extract(document)\n"
    )

    class Models:
        def embed(self, texts: list[str]) -> list[list[float]]:
            return [[1.0] for _ in texts]

        def rerank(self, query: str, documents: list[str]) -> list[float]:
            return [0.0 for _ in documents]

    result = grade(task, code, "visible", generator=Reader(), models=Models())
    assert result.cases is not None
    assert all("no model" in (c.error or "") for c in result.cases)


def test_a_value_json_cannot_carry_fails_its_case_alone(task):
    """A component returning a set is answered an error, not a crashed run."""
    code = component("reference") + "\ndef extract(document):\n    return {'vendor': {1}}\n"
    result = grade(task, code, "visible", generator=Reader())
    assert result.error is None and result.cases is not None
    assert all("TypeError" in (c.error or "") for c in result.cases)


def test_the_driver_is_sent_the_schema_and_no_key(task):
    """The documents travel as inputs and the schema in the header."""
    sent: list[bytes] = []

    def recording(stdin: bytes, answer: Answer) -> bytes:
        sent.append(stdin)
        return launch_locally(stdin, answer)

    graded(task, "reference", launch=recording)
    header = json.loads(sent[0])
    assert header["schema"] == list(task.schema) and header["documents"] == []
    assert "expected" not in sent[0].decode() and 'Larkspur Mills\\"' not in sent[0].decode()

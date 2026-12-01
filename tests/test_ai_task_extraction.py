import json
from dataclasses import dataclass, field

import pytest
from climb_harness import AITask as HarnessTask
from climb_harness import Grading
from commands import connected, run_cli

from climb.ai_tasks import AIDraftStore, AIOutcomeLog, AITaskStore, Fixed, new_draft
from climb.ai_tasks import extraction as module
from climb.ai_tasks import extraction_sites as xsites
from climb.ai_tasks.extraction import GENERATION, ExtractionWriting
from climb.ai_tasks.extraction_slices import SLICES, dates_in, numbers_in, problem, slice_of
from climb.calls import CallLog, Reply
from climb.log.model_recordings import ModelRecordingLog
from climb.schema import AIGate, AITaskKind, AIWritingState

FIELDS = [
    {"name": "customer", "type": "string", "description": "Who ordered.", "values": []},
    {"name": "total", "type": "number", "description": "The amount owed.", "values": []},
    {"name": "due", "type": "date", "description": "When it is due.", "values": []},
    {
        "name": "depot",
        "type": "choice",
        "description": "Which depot.",
        "values": ["North", "South"],
    },
]
SCHEMA = [{k: v for k, v in f.items() if k != "values" or f["type"] == "choice"} for f in FIELDS]


def document(shape: str, n: int) -> tuple[str, dict[str, tuple[str | None, str | None]]]:
    """A document of the shape, and each field's value and span."""
    who = f"Ada Lane {chr(97 + n % 26)}{chr(97 + n // 26 % 26)}"
    if shape == "absent":
        text = f"Order from {who}. Total 80. Depot South. The due date is to be agreed."
        return text, {
            "customer": (who, who),
            "total": ("80", "80"),
            "due": (None, None),
            "depot": ("South", "South"),
        }
    if shape == "distractor":
        text = (
            f"Order from {who}, placed 2026-02-01. Total 40, unit 7. Due 2026-03-09. Depot North."
        )
        return text, {
            "customer": (who, who),
            "total": ("40", "40"),
            "due": ("2026-03-09", "2026-03-09"),
            "depot": ("North", "North"),
        }
    if shape == "normalised":
        text = f"Order from {who}. Total £1,200. Due 4 March 2026. Send it from the north one."
        return text, {
            "customer": (who, who),
            "total": ("1200", "£1,200"),
            "due": ("2026-03-04", "4 March 2026"),
            "depot": ("North", "the north one"),
        }
    text = f"Order from {who}. Total 120. Due 2026-03-04. Depot North."
    return text, {
        "customer": (who, who),
        "total": ("120", "120"),
        "due": ("2026-03-04", "2026-03-04"),
        "depot": ("North", "North"),
    }


@dataclass
class FakeSites:
    """Answers the schema call, each shape's documents, and the key site from
    the values it wrote; `misread` names the text the key site reads wrongly."""

    fields: list[dict] = field(default_factory=lambda: FIELDS)
    misread: str = "\0"
    written: dict[str, dict[str, str | None]] = field(default_factory=dict)
    calls: int = 0

    def __call__(self, **kwargs) -> Reply:
        system, content = kwargs["system"], kwargs["content"]
        self.calls += 1
        if system == xsites.CORPUS_SYSTEM and xsites.SCHEMA_ASK in content:
            answer = {"setting": "Varrow Bay", "kind": "Orders.", "fields": self.fields}
            return Reply(text=json.dumps(answer), stop_reason="x")
        if system == xsites.CORPUS_SYSTEM:
            shape = next(s for s, asked in xsites.SHAPES.items() if asked in content)
            documents = []
            for i in range(2):
                text, values = document(shape, self.calls * 10 + i)
                self.written[text] = {name: v for name, (v, _) in values.items()}
                fields = [{"name": k, "value": v, "span": s} for k, (v, s) in values.items()]
                documents.append({"text": text, "fields": fields})
            return Reply(text=json.dumps({"documents": documents}), stop_reason="x")
        read = []
        for block in content.split('<document number="')[1:]:
            number = int(block.split('"')[0])
            text = block.split(">\n", 1)[1].split("\n</document>")[0]
            values = dict(self.written[text])
            if self.misread in text:
                values["total"] = "999"
            read.append(
                {"document": number, "fields": [{"name": k, "value": v} for k, v in values.items()]}
            )
        return Reply(text=json.dumps({"documents": read}), stop_reason="x")


def graded_as(reference: float, baseline: float):
    def grade(task: HarnessTask, code: str, which: str) -> Grading:
        score = reference if code == "REF" else baseline
        slices = dict.fromkeys(SLICES, score)
        return Grading(which, score, slices, (), False, None, tokens=10, most_tokens=20)

    return grade


@pytest.fixture
def few(monkeypatch):
    monkeypatch.setattr(module, "LEAST", 1)
    monkeypatch.setattr(module, "PLAN", tuple((shape, 2) for shape in SLICES))


def written(database, fake: FakeSites, grade=None) -> ExtractionWriting:
    return ExtractionWriting(
        transport=fake,
        log=CallLog(database),
        drafts=AIDraftStore(database),
        tasks=AITaskStore(database),
        outcomes=AIOutcomeLog(database),
        fixed=Fixed(reference="REF", baseline="BASE", models={}, generation=GENERATION),
        grade=grade or graded_as(1.0, 0.0),
        workers=1,
        say=lambda _line: None,
    )


def extraction_draft():
    return new_draft(7, kind=AITaskKind.EXTRACTION)


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_an_extraction_draft_lands_with_its_schema_and_hosted_model(database):
    """The task stores the schema and the model, and serves no documents."""
    run = written(database, FakeSites())
    draft = run.write(extraction_draft())
    assert draft.state is AIWritingState.LANDED
    (task,) = run.tasks.tasks()
    assert (task.kind, task.interface, task.documents) == ("extraction", "extraction", {})
    assert [f["name"] for f in task.extraction_schema or []] == [
        "customer",
        "total",
        "due",
        "depot",
    ]
    assert task.generation == GENERATION
    assert {c.slice for c in run.tasks.cases(task.id)} == set(SLICES)


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_document_the_key_site_reads_otherwise_is_dropped(database):
    """A second reading of a field means two readings, so the case leaves."""
    run = written(database, FakeSites(misread="Ada Lane va."))
    draft = run.write(extraction_draft())
    dropped = [d.text for d in draft.extraction if d.dropped == "key disagreed"]
    assert len(dropped) == 1 and "Ada Lane va." in dropped[0]
    (key,) = [o for o in run.outcomes.for_writing(draft.id) if o.site == "key"]
    assert key.dropped == 1


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_schema_without_a_choice_field_is_rejected(database):
    """Every schema holds a date, a number and a choice field."""
    fake = FakeSites(fields=[f for f in FIELDS if f["type"] != "choice"])
    draft = written(database, fake).write(extraction_draft())
    assert (draft.state, draft.gate) == (AIWritingState.REJECTED, AIGate.NO_VALUE)


def test_each_shape_lands_in_its_slice():
    """Code reads the slice from the document, its key and its spans."""
    for shape in SLICES:
        text, values = document(shape, 1)
        key = [json.dumps(module.keyed(f, values[f["name"]][0])) for f in SCHEMA]
        spans = {k: s for k, (_, s) in values.items() if s}
        assert slice_of(SCHEMA, text, key, spans) == shape


def test_the_parsers_read_each_date_form_and_skip_dates_for_numbers():
    """A date's digits are not numbers, so a date alone is no distractor."""
    text = "Due 4 March 2026, or March 5th, 2026, or 2026-03-06; total 1,200.50"
    assert [day for day, _ in dates_in(text)] == ["2026-03-06", "2026-03-04", "2026-03-05"]
    assert numbers_in(text) == [1200.5]


@pytest.mark.parametrize(
    ("spans", "reason"),
    [
        ({"customer": "Bo", "total": "80"}, "customer: a string's key is not its span"),
        ({"customer": "Ada", "total": "90"}, "total: its span reads 90"),
        ({"customer": "Ada", "total": "eighty"}, "total: its span is not in the text"),
    ],
)
def test_code_drops_a_document_its_spans_do_not_support(spans, reason):
    """A span is in the text word for word, and reads as its key."""
    text = "From Ada and Bo: 80 crates, or 90 at most."
    values = ["Ada", 80, None, None]
    assert (problem(SCHEMA, text, values, spans) or "").startswith(reason)


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_hosted_landing_replays_and_stores_the_calls(database, monkeypatch, tmp_path):
    """Landing calls each case once per component and saves the answers."""
    monkeypatch.setattr(module, "PLAN", tuple((shape, 2) for shape in SLICES for _ in range(4)))
    sites = FakeSites()
    sent = []

    def model(**kwargs):
        if kwargs["system"] not in {"reference", "baseline"}:
            return sites(**kwargs)
        sent.append(kwargs)
        if kwargs["system"] == "baseline":
            answer = {}
        else:
            answer = dict(sites.written[kwargs["content"]])
            if answer["total"] is not None:
                answer["total"] = int(answer["total"])
        return Reply(text=json.dumps(answer), stop_reason="stop", input_tokens=len(sent))

    code = (
        "import gateway, json\n"
        "def prepare(schema, seed): pass\n"
        "def extract(document):\n"
        "    return json.loads(gateway.generate(document, system={system!r}))\n"
    )

    for component in ("reference", "baseline"):
        (tmp_path / f"{component}.py").write_text(code.format(system=component))
    connected(database, monkeypatch)
    monkeypatch.delenv("CLIMB_GRADER", raising=False)
    drafts = AIDraftStore(database)
    drafts.put(extraction_draft())
    run_cli(
        monkeypatch,
        "ai-task",
        "generate",
        "--kind",
        "extraction",
        "--components",
        str(tmp_path),
        "--workers",
        "1",
        "--resume",
        client=model,
    )
    (draft,) = drafts.all()
    assert draft.state is AIWritingState.LANDED, draft.held or draft.gate
    tasks = AITaskStore(database)
    (task,) = tasks.tasks()
    recordings = ModelRecordingLog(database).for_task(task.id)
    assert len(recordings) == len(sent) == 2 * len(tasks.cases(task.id))
    calls = {call.id: call for call in CallLog(database).all()}
    assert all(calls[one.call_id].response == one.response for one in recordings)
    assert [one.tokens for one in recordings] == list(range(1, len(sent) + 1))
    assert {one.model for one in recordings} == {GENERATION.model}
    assert {json.loads(one.request)["system"] for one in recordings} == {"reference", "baseline"}

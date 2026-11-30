"""The two calls writing an extraction task: the corpus and the key.
`cli/ai-task-generation/extraction.md` gives what each is shown."""

import json
from typing import Any

from pydantic import BaseModel

from climb.ai_tasks.sites import STRING, ask_site, json_array, json_object
from climb.calls import CallLog, Transport
from climb.schema import Call, Configuration

TYPES = ("string", "number", "date", "choice")
NULLABLE = {"type": ["string", "null"]}

SHAPES = {
    "typical": (
        "documents stating every field of the schema plainly, each value in its canonical "
        "form. A document holds no date and no number other than the fields' values"
    ),
    "absent": (
        "documents each leaving one to three fields of the schema unstated. A document may "
        "mention a field it leaves out without giving its value, such as `the return date is "
        "still to be agreed`, and never gives or implies the value. Each stated value is in "
        "its canonical form"
    ),
    "distractor": (
        "documents stating every field, each also holding dates and numbers that are no "
        "field's value, of the types the schema's date and number fields have: an order date "
        "beside a delivery date, a daily rate beside a total, a unit number. Each stated "
        "value is in its canonical form"
    ),
    "normalised": (
        "documents stating every field, each value written as a person writes it rather than "
        "in its canonical form: a date as `3 March 2026` or `March 3rd, 2026`, a number with a "
        "currency sign, a thousands separator or as a word, a choice value in other words, "
        "such as `we'll fetch them ourselves` for `collect`"
    ),
}

CORPUS_SYSTEM = """You write the material of a field extraction exercise: short documents
in an invented setting, such as a fictional organisation, town or product, that no reader
can know anything about from outside the documents, and the schema of fields a reader
fills from each document.

A value's canonical form: a string is copied from the document word for word; a number
is digits with at most one decimal point, with no currency, unit or separator; a date is
YYYY-MM-DD; a choice is one of the field's listed values. Every date in a document names
its year."""

SCHEMA_ASK = """Choose one kind of document a person in this setting sends or files, such
as a booking request, an incident report or a supplier invoice. Write a schema of six to
eight fields a reader fills from one such document.

Each field has a name in lowercase snake_case, a type (string, number, date or choice) and
one line describing it precisely enough to tell it from every other field. The schema holds
at least one date, one number and one choice field. A choice field lists two to five
values, and every other field lists none. Two fields of one type, such as two dates, make
a better schema: a reader can then put a value in the wrong field.

Return the setting, the kind of document in one line, and the schema."""


class Field(BaseModel):
    name: str
    type: str
    description: str
    values: list[str]


class Schema(BaseModel):
    setting: str
    kind: str
    fields: list[Field]

    def rendered(self) -> str:
        lines: list[str] = []
        for f in self.fields:
            listed = f" One of: {', '.join(f.values)}." if f.type == "choice" else ""
            lines.append(f"- {f.name} ({f.type}): {f.description}{listed}")
        return "\n".join(lines)


def write_schema(
    transport: Transport,
    log: CallLog,
    *,
    earlier_settings: list[str],
    configuration: Configuration,
) -> tuple[Schema, Call]:
    where = "Invent the setting, and describe it in one line as `setting`."
    if earlier_settings:
        listed = "\n".join(f"- {one}" for one in earlier_settings)
        where += f" It must be unlike each of these earlier tasks' settings:\n{listed}"
    field = json_object(
        {
            "name": STRING,
            "type": {"type": "string", "enum": list(TYPES)},
            "description": STRING,
            "values": json_array(STRING),
        }
    )
    schema = json_object({"setting": STRING, "kind": STRING, "fields": json_array(field)})
    text, call = ask_site(
        transport, log, configuration, CORPUS_SYSTEM, f"{where}\n\n{SCHEMA_ASK}", schema
    )
    return Schema.model_validate_json(text), call


class WrittenField(BaseModel):
    name: str
    value: str | None
    span: str | None


class Written(BaseModel):
    text: str
    fields: list[WrittenField]


def write_documents(
    transport: Transport,
    log: CallLog,
    *,
    schema: Schema,
    shape: str,
    count: int,
    configuration: Configuration,
) -> tuple[list[Written], Call]:
    content = (
        f"The setting: {schema.setting}\nThe documents: {schema.kind}\n\n"
        f"The schema:\n{schema.rendered()}\n\n"
        f"Write {count} {SHAPES[shape]}. Each document is 60 to 160 words, about its own "
        "matter, with names and values unlike the other documents'.\n\n"
        "For each document, list every field of the schema with its value and its span. "
        "The value is in its canonical form, written as a string. The span is the exact "
        "words of the document stating the value, copied character for character. A field "
        "the document does not state has value null and span null."
    )
    field = json_object({"name": STRING, "value": NULLABLE, "span": NULLABLE})
    document = json_object({"text": STRING, "fields": json_array(field)})
    answer = json_object({"documents": json_array(document)})
    text, call = ask_site(transport, log, configuration, CORPUS_SYSTEM, content, answer)
    return [Written.model_validate(d) for d in json.loads(text)["documents"]], call


KEY_SYSTEM = """You fill a schema's fields from documents. For each document, answer every
field's value in its canonical form, or null where the document does not state it. Never
guess a value, and never compute one from other fields.

A value's canonical form: a string is copied from the document word for word; a number
is digits with at most one decimal point, with no currency, unit or separator; a date is
YYYY-MM-DD; a choice is one of the field's listed values."""


def read_keys(
    transport: Transport,
    log: CallLog,
    *,
    schema: Schema,
    documents: list[tuple[int, str]],
    configuration: Configuration,
) -> tuple[dict[int, dict[str, str | None]], Call]:
    """Each document's values by field name, keyed by the document's number."""
    blocks = "\n\n".join(f'<document number="{n}">\n{text}\n</document>' for n, text in documents)
    content = f"The schema:\n{schema.rendered()}\n\n{blocks}"
    field = json_object({"name": STRING, "value": NULLABLE})
    one = json_object({"document": {"type": "integer"}, "fields": json_array(field)})
    answer = json_object({"documents": json_array(one)})
    text, call = ask_site(transport, log, configuration, KEY_SYSTEM, content, answer)
    read: dict[int, dict[str, str | None]] = {}
    wanted = {n for n, _ in documents}
    for found in json.loads(text)["documents"]:
        if found["document"] in wanted:
            read[found["document"]] = {f["name"]: f["value"] for f in found["fields"]}
    return read, call


def as_fields(schema: Schema) -> list[dict[str, Any]]:
    """The schema as the harness and the task store it."""
    return [
        {"name": f.name, "type": f.type, "description": f.description}
        | ({"values": f.values} if f.type == "choice" else {})
        for f in schema.fields
    ]

"""The three calls writing a retrieval task: the corpus, the queries and the
key. `cli/ai-task-generation/README.md` gives what each is shown."""

import json
import random
from typing import Any

from pydantic import BaseModel

from climb.ai_tasks import families
from climb.ai_tasks.slices import content as words
from climb.calls import CallLog, Transport, ask
from climb.schema import Call, Configuration

CORPUS_DEFAULT = Configuration(model="gpt-6.2-sol", effort="medium", pin="codex-cli")
QUERIES_DEFAULT = Configuration(model="claude-sonnet-5-5", effort="medium", pin="claude-code")
KEY_DEFAULT = Configuration(model="claude-sonnet-5-5", effort="medium", pin="claude-code")


class SiteFailed(Exception):
    pass


def ask_site(
    transport: Transport,
    log: CallLog,
    configuration: Configuration,
    system: str,
    content: str,
    schema: dict[str, Any],
) -> tuple[str, Call]:
    call, text = ask(
        transport, log, system=system, content=content, configuration=configuration, schema=schema
    )
    if text is None:
        raise SiteFailed(call.error or "no answer")
    return text, call


def json_object(properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


def json_array(items: dict[str, Any]) -> dict[str, Any]:
    return {"type": "array", "items": items}


STRING = {"type": "string"}

# the documents a corpus call is asked for, by shape
SHAPES = {
    "plain": (
        "documents of 180 to 260 words, each on its own topic within the setting, each "
        "holding five planted facts: specific, checkable details such as a number, a name, a "
        "day or a rule"
    ),
    "pairs": (
        "pairs of near-duplicate documents of 40 to 46 words: the second of each pair repeats "
        "the first word for word except for one planted fact, a sentence of at most 10 words, "
        "changed to a different value and a different condition, such as a weekday fare and a "
        "weekend fare. Each document of a pair has that one fact as its only planted fact. List "
        "the two documents of a pair next to each other"
    ),
}

# each family: its prompt, its schema, its parts and the code writing it out
FAMILIES: dict[str, tuple[str, Any, Any, Any]] = {
    "codes": (
        families.CODES_PROMPT,
        families.code_schema,
        families.CodeParts,
        families.coded_family,
    ),
    "split": (
        families.SPLIT_PROMPT,
        families.split_schema,
        families.SplitParts,
        families.split_family,
    ),
}

CORPUS_SYSTEM = """You write the corpus of a retrieval exercise: documents in an invented
setting, such as a fictional organisation, town or product, that no reader can know
anything about from outside the documents.

Each document carries planted facts. A planted fact is one sentence copied exactly,
character for character, from the document's text. Write each fact as a whole
sentence of the text. Write plain prose with no headings, lists or markup."""


class _Document(BaseModel):
    title: str
    text: str
    facts: list[str]


class Corpus(BaseModel):
    setting: str
    documents: list[_Document]


def write_corpus(
    transport: Transport,
    log: CallLog,
    *,
    shape: str,
    count: int,
    setting: str | None,
    earlier_settings: list[str],
    titles: list[str],
    seed: int = 0,
    configuration: Configuration = CORPUS_DEFAULT,
) -> tuple[Corpus, Call]:
    """`count` documents of a written shape, or for a family, how many of its
    members carry planted facts."""
    if setting is None:
        where = "Invent the setting, and describe it in one line as `setting`."
        if earlier_settings:
            listed = "\n".join(f"- {one}" for one in earlier_settings)
            where += f" It must be unlike each of these earlier tasks' settings:\n{listed}"
    else:
        where = f"The setting is fixed: {setting}. Return it unchanged as `setting`."
    if titles:
        where += "\nThe corpus already holds these documents; write about other things:\n"
        where += "\n".join(f"- {one}" for one in titles)
    if shape in FAMILIES:
        prompt, schema_of, parts_of, build = FAMILIES[shape]
        schema = schema_of(STRING, json_object, json_array)
        text, call = ask_site(
            transport, log, configuration, CORPUS_SYSTEM, f"{where}\n\nWrite {prompt}.", schema
        )
        parts = parts_of.model_validate_json(text)
        members = build(parts, random.Random(f"{seed}:{shape}"), count)
        documents = [
            _Document(title=f"{shape} {n}", text=member, facts=facts)
            for n, (member, facts) in enumerate(members)
        ]
        return Corpus(setting=parts.setting, documents=documents), call
    content = f"{where}\n\nWrite {count} {SHAPES[shape]}."
    document = json_object({"title": STRING, "text": STRING, "facts": json_array(STRING)})
    schema = json_object({"setting": STRING, "documents": json_array(document)})
    text, call = ask_site(transport, log, configuration, CORPUS_SYSTEM, content, schema)
    return Corpus.model_validate_json(text), call


AIMS = {
    "typical": "a plain question a user would ask, in any words",
    "split": "a question naming both of the item's attributes, asking for its specific detail",
    "paraphrase": (
        "a question that uses none of the document's words, apart from words such as "
        "`the`, `is` or `what`: only synonyms and other phrasings"
    ),
    "identifier": "a question naming the fact's code exactly, and no other detail of the fact",
    "distractor": (
        "a question naming the condition that sets this fact apart, such as `weekend`, so "
        "that the document's near-duplicate does not answer it"
    ),
}

QUERIES_SYSTEM = """You write the queries of a retrieval exercise. You are shown one
document and its planted facts, each with the kind of query to write for it.

Each query is a question a user would type into a search box, and the fact answers
it. A reader holding only the query must be able to tell which fact it asks for.
Never copy the fact's sentence into the query."""


def write_queries(
    transport: Transport,
    log: CallLog,
    *,
    document: str,
    facts: list[tuple[int, str, str]],
    configuration: Configuration = QUERIES_DEFAULT,
) -> tuple[dict[int, str], Call]:
    """A query per fact, keyed by each fact's number."""
    listed = "\n".join(f"{n}. [{AIMS[aim]}] {fact}" for n, fact, aim in facts)
    content = f"<document>\n{document}\n</document>\n\nThe facts, each with its kind:\n{listed}"
    if any(aim == "paraphrase" for _, _, aim in facts):
        # the rule the code reads the slice by, named so the query can keep it
        avoided = ", ".join(sorted(words(document)))
        content += f"\n\nA query using none of the document's words avoids all of these:\n{avoided}"
    schema = json_object(
        {"queries": json_array(json_object({"fact": {"type": "integer"}, "query": STRING}))}
    )
    text, call = ask_site(transport, log, configuration, QUERIES_SYSTEM, content, schema)
    asked = {n for n, _, _ in facts}
    answered = json.loads(text)["queries"]
    return {one["fact"]: one["query"] for one in answered if one["fact"] in asked}, call


KEY_SYSTEM = """You judge a retrieval exercise. For each query you are shown candidate
documents. Name the one document whose text answers the query. Answer `none` where no
candidate answers it, and where two or more candidates answer it equally."""


def name_keys(
    transport: Transport,
    log: CallLog,
    *,
    queries: list[tuple[int, str, list[tuple[str, str]]]],
    configuration: Configuration = KEY_DEFAULT,
) -> tuple[dict[int, str | None], Call]:
    """The document each query's candidates name, or None."""
    blocks: list[str] = []
    for n, query, shown in queries:
        documents = "\n".join(f'<document id="{doc}">\n{text}\n</document>' for doc, text in shown)
        blocks.append(f'<query number="{n}">\n{query}\n</query>\n{documents}')
    schema = json_object(
        {"keys": json_array(json_object({"query": {"type": "integer"}, "document": STRING}))}
    )
    text, call = ask_site(transport, log, configuration, KEY_SYSTEM, "\n\n".join(blocks), schema)
    named = {one["query"]: one["document"] for one in json.loads(text)["keys"]}
    return {n: (None if named.get(n, "none") == "none" else named[n]) for n, _, _ in queries}, call

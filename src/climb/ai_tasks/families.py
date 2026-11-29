"""The confusable families of a retrieval corpus: the corpus site writes each
family's parts, and code writes out every member.
`cli/ai-task-generation/README.md` gives why code builds them."""

import itertools
import random
from collections.abc import Callable
from typing import Any

from pydantic import BaseModel

from climb.ai_tasks.slices import CHUNK

ALNUM = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODED = 120  # the coded family's members
DETAILS = range(10, 100)  # the split family's specific numbers

CODES_PROMPT = (
    "the parts of one family of about 120 short notices on one shared subject, such as "
    "fault notices for the town's lamps. Code fills the parts in, so write each template "
    "once. Give `code_prefix`, two or three capital letters every code starts with; "
    "`templates`, five notice templates of 35 to 45 words, each in its own wording, using "
    "the placeholders {code}, {thing}, {observed} and {action}, and each holding two "
    "planted facts: sentences of the template, copied exactly, each containing {code}; "
    "`things`, ten items the notices are about; `observed`, eight things noticed; and "
    "`actions`, ten actions taken"
)

SPLIT_PROMPT = (
    "the parts of one family of 64 documents describing items of one kind, each named by "
    "two attributes. Code fills the parts in, so write each part once. Give `core`, "
    "sentences of 30 to 36 words in all that open every document alike and name neither "
    "attribute; `optional`, four short sentences of about 2, 4, 7 and 11 words that fit "
    "after the core in any combination; `fact`, one sentence using {first}, then {second} "
    "4 to 8 words later, then {detail}, a number with its unit around it, such as "
    "`from pier {detail}`; `first_values` and `second_values`, eight one-word values each; "
    "and `rests`, four closing passages of 30 to 50 words, each fitting any document"
)


class _Template(BaseModel):
    text: str
    facts: list[str]


class CodeParts(BaseModel):
    setting: str
    code_prefix: str
    templates: list[_Template]
    things: list[str]
    observed: list[str]
    actions: list[str]


class SplitParts(BaseModel):
    setting: str
    core: str
    optional: list[str]
    fact: str
    first_values: list[str]
    second_values: list[str]
    rests: list[str]


type Json = dict[str, Any]
type Wrap = Callable[[Json], Json]


def code_schema(string: Json, obj: Wrap, array: Wrap) -> Json:
    template = obj({"text": string, "facts": array(string)})
    lists = {name: array(string) for name in ("things", "observed", "actions")}
    return obj({"setting": string, "code_prefix": string, "templates": array(template), **lists})


def split_schema(string: Json, obj: Wrap, array: Wrap) -> Json:
    lists = {name: array(string) for name in ("optional", "first_values", "second_values", "rests")}
    return obj({"setting": string, "core": string, "fact": string, **lists})


type Member = tuple[str, list[str]]  # a document's text and its planted facts


def _filled(template: str, values: dict[str, str]) -> str:
    # replace rather than format: model prose may hold braces of its own
    for name, value in values.items():
        template = template.replace("{" + name + "}", value)
    return template


def _codes(prefix: str, rng: random.Random, count: int) -> list[str]:
    found: set[str] = set()
    while len(found) < count:
        code = "".join(rng.choice(ALNUM) for _ in range(4))
        # a digit in every code: the slice reads a digit token as an identifier
        if any(c.isdigit() for c in code):
            found.add(f"{prefix.strip().upper()}-{code}")
    return sorted(found)


def coded_family(parts: CodeParts, rng: random.Random, carrying: int) -> list[Member]:
    """About 120 notices, each one template filled with its own code and
    values; `carrying` of them keep their planted facts."""
    members: list[Member] = []
    for code in _codes(parts.code_prefix, rng, CODED):
        template = rng.choice(parts.templates)
        values = {
            "code": code,
            "thing": rng.choice(parts.things),
            "observed": rng.choice(parts.observed),
            "action": rng.choice(parts.actions),
        }
        text = _filled(template.text, values)
        facts = [f for f in (_filled(one, values) for one in template.facts) if f in text]
        members.append((text, facts))
    return _carried(members, rng, carrying)


def _word_at(words: list[str], value: str) -> int | None:
    first = value.split()[0] if value.split() else value
    return next((i for i, w in enumerate(words) if first in w), None)


def _opening(core: str, optional: list[str], least: int, most: int) -> str | None:
    """The core and the optional sentences whose words come to between
    `least` and `most`, the fewest added first."""
    base = len(core.split())
    for size in range(len(optional) + 1):
        for chosen in itertools.combinations(optional, size):
            if least <= base + sum(len(one.split()) for one in chosen) <= most:
                return " ".join([core.strip(), *(one.strip() for one in chosen)])
    return None


def split_family(parts: SplitParts, rng: random.Random, carrying: int) -> list[Member]:
    """Every pair of values. Each fact is placed so its first value falls in
    the baseline's first chunk and its second value in the next."""
    details = rng.sample(DETAILS, len(parts.first_values) * len(parts.second_values))
    members: list[Member] = []
    pairs = itertools.product(parts.first_values, parts.second_values)
    for (first, second), detail in zip(pairs, details, strict=False):
        fact = _filled(parts.fact, {"first": first, "second": second, "detail": str(detail)})
        words = fact.split()
        at_first, at_second = _word_at(words, first), _word_at(words, second)
        if at_first is None or at_second is None or at_second <= at_first:
            continue
        opening = _opening(parts.core, parts.optional, CHUNK - at_second, CHUNK - 1 - at_first)
        if opening is None:
            continue
        rest = parts.rests[len(members) % len(parts.rests)] if parts.rests else ""
        members.append((f"{opening} {fact} {rest.strip()}".strip(), [fact]))
    return _carried(members, rng, carrying)


def _carried(members: list[Member], rng: random.Random, carrying: int) -> list[Member]:
    # the rest stay in the corpus as confusers, asked about by no query
    kept = set(rng.sample(range(len(members)), min(carrying, len(members))))
    return [(text, facts if n in kept else []) for n, (text, facts) in enumerate(members)]

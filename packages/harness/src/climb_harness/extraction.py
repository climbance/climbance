"""The extraction kind's schema check and field scoring:
`concepts/ai-task-kinds.md`."""

import datetime
import json
import math
import re
from collections.abc import Sequence
from typing import Any, Literal, cast

type Field = dict[str, Any]
type Outcome = Literal["hit", "extra", "missed", "wrong", "absent"]

TYPES = ("string", "number", "date", "choice")
ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def check_schema(schema: Sequence[Field]) -> None:
    names = [field.get("name") for field in schema]
    if not names or len(set(names)) != len(names):
        raise ValueError("a schema names each field once, and at least one")
    for field in schema:
        if field.get("type") not in TYPES:
            raise ValueError(f"field {field.get('name')!r}: the types are {TYPES}")
        if field["type"] == "choice" and not field.get("values"):
            raise ValueError(f"choice field {field['name']!r} lists no values")


def canonical(field: Field, value: object) -> object:
    """The value as its field's type compares it; ValueError outside it."""
    kind = field["type"]
    if value is None:
        return None
    if kind == "number":
        if isinstance(value, bool) or not isinstance(value, int | float):
            raise ValueError("not a number")
        if not math.isfinite(value):
            raise ValueError("not a finite number")
        # 3 and 3.0 are one value
        return int(value) if float(value).is_integer() else float(value)
    if not isinstance(value, str):
        raise ValueError("not a string")
    if kind == "string":
        return " ".join(value.split()).casefold()
    if kind == "date":
        if not ISO_DATE.fullmatch(value):
            raise ValueError("not a YYYY-MM-DD date")
        datetime.date.fromisoformat(value)
        return value
    if value not in field["values"]:
        raise ValueError(f"not one of {field['values']}")
    return value


def read_answer(schema: Sequence[Field], raw: object) -> tuple[tuple[str, ...], str | None]:
    """Each field's value as JSON, in the schema's order, and why the answer
    is outside the schema, or None."""
    if not isinstance(raw, dict):
        return (), f"the answer is a {type(raw).__name__}, not a dict"
    answer = cast(dict[str, object], raw)
    names = [field["name"] for field in schema]
    if unknown := sorted(set(answer) - set(names)):
        return (), f"fields the schema lacks: {unknown}"
    if missing := [name for name in names if name not in answer]:
        return (), f"fields missing: {missing}"
    for field in schema:
        try:
            canonical(field, answer[field["name"]])
        except ValueError as refused:
            return (), f"{field['name']}: {refused}"
    return tuple(json.dumps(answer[name], ensure_ascii=False) for name in names), None


def outcomes(
    schema: Sequence[Field], answer: Sequence[str], expected: Sequence[str]
) -> tuple[Outcome, ...]:
    """Each field's outcome. An answer outside the schema, empty, misses
    every stated field."""
    values = [json.loads(one) for one in answer] if answer else [None] * len(schema)
    keys = [json.loads(one) for one in expected]
    return tuple(
        _outcome(canonical(field, value), canonical(field, key))
        for field, value, key in zip(schema, values, keys, strict=True)
    )


def _outcome(value: object, key: object) -> Outcome:
    if key is None:
        return "absent" if value is None else "extra"
    if value is None:
        return "missed"
    return "hit" if value == key else "wrong"


def counts(found: Sequence[Outcome]) -> tuple[int, int, int]:
    """True positives, false positives and false negatives: a wrong value is
    one of each of the last two."""
    hits = found.count("hit")
    wrong = found.count("wrong")
    return hits, found.count("extra") + wrong, found.count("missed") + wrong


def f1(found: Sequence[Outcome]) -> float:
    hits, extra, missed = counts(found)
    # every document states a field, so the denominator is never zero
    return 2 * hits / (2 * hits + extra + missed)


def precision_recall(found: Sequence[Outcome]) -> tuple[float | None, float | None]:
    """None where nothing was answered, or nothing was stated."""
    hits, extra, missed = counts(found)
    answered, stated = hits + extra, hits + missed
    return (hits / answered if answered else None, hits / stated if stated else None)

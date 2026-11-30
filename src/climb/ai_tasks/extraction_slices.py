"""The parts of an extraction task code decides: each document's key and its
checks, and each case's slice. `cli/ai-task-generation/extraction.md` gives
each rule."""

import datetime
import json
import re
from collections.abc import Sequence
from typing import Any

from climb_harness.extraction import canonical

SLICES = ("absent", "distractor", "normalised", "typical")

MONTHS = {
    name: n
    for n, names in enumerate(
        [
            ("january", "jan"),
            ("february", "feb"),
            ("march", "mar"),
            ("april", "apr"),
            ("may",),
            ("june", "jun"),
            ("july", "jul"),
            ("august", "aug"),
            ("september", "sep", "sept"),
            ("october", "oct"),
            ("november", "nov"),
            ("december", "dec"),
        ],
        start=1,
    )
    for name in names
}
MONTH = "|".join(sorted(MONTHS, key=len, reverse=True))
ORDINAL = r"(\d{1,2})(?:st|nd|rd|th)?"
DATES = [
    (re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b"), ("y", "m", "d")),
    (re.compile(rf"\b{ORDINAL}(?:\s+of)?\s+({MONTH})\.?,?\s+(\d{{4}})\b", re.I), ("d", "M", "y")),
    (re.compile(rf"\b({MONTH})\.?\s+{ORDINAL},?\s+(\d{{4}})\b", re.I), ("M", "d", "y")),
]
NUMBER = re.compile(r"(?<![\w.])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\w)|(?<![\w.,])\d+(?:\.\d+)?(?!\w)")


def flat(text: str) -> str:
    return " ".join(text.split()).casefold()


def dates_in(text: str) -> list[tuple[str, tuple[int, int]]]:
    """Every date the fixed parsers find, as YYYY-MM-DD, with its span."""
    found: list[tuple[str, tuple[int, int]]] = []
    for pattern, order in DATES:
        for match in pattern.finditer(text):
            parts = dict(zip(order, match.groups(), strict=True))
            month = int(parts["m"]) if "m" in parts else MONTHS[parts["M"].lower()]
            try:
                day = datetime.date(int(parts["y"]), month, int(parts["d"]))
            except ValueError:
                continue
            found.append((day.isoformat(), match.span()))
    return found


def numbers_in(text: str) -> list[float]:
    """Every number outside a date."""
    for _, (start, end) in sorted(dates_in(text), key=lambda d: -d[1][0]):
        text = text[:start] + " " * (end - start) + text[end:]
    return [float(m.group().replace(",", "")) for m in NUMBER.finditer(text)]


def keyed(field: dict[str, Any], value: str | None) -> object:
    """A written value as its field's type holds it; ValueError outside it."""
    if value is None:
        return None
    if field["type"] == "number":
        number = float(value.replace(",", "").strip())
        return canonical(field, number)
    canonical(field, value)
    return value


def problem(
    schema: Sequence[dict[str, Any]], text: str, values: list[Any], spans: dict[str, str]
) -> str | None:
    """Why the document leaves the set, or None: code's checks before the key
    site reads it."""
    if all(value is None for value in values):
        return "states no field"
    for field, value in zip(schema, values, strict=True):
        if value is None:
            continue
        span = spans.get(field["name"])
        if not span or flat(span) not in flat(text):
            return f"{field['name']}: its span is not in the text"
        if field["type"] == "string" and flat(span) != flat(value):
            return f"{field['name']}: a string's key is not its span"
        parsed = parsed_span(field, span)
        if parsed is not None and parsed != value:
            return f"{field['name']}: its span reads {parsed}, not {value}"
    return None


def parsed_span(field: dict[str, Any], span: str) -> object:
    """The span read by the fixed parsers where they read it whole, or None."""
    if field["type"] == "date":
        found = dates_in(span)
        return found[0][0] if len(found) == 1 else None
    if field["type"] == "number":
        found = numbers_in(span)
        return canonical(field, found[0]) if len(found) == 1 else None
    return None


def slice_of(
    schema: Sequence[dict[str, Any]], text: str, key: list[str], spans: dict[str, str]
) -> str:
    values = [json.loads(one) for one in key]
    if any(value is None for value in values):
        return "absent"
    if _distractor(schema, text, values, spans):
        return "distractor"
    for field, value in zip(schema, values, strict=True):
        span = spans.get(field["name"], "")
        if flat(span) != flat(str(value)):
            return "normalised"
    return "typical"


def _distractor(
    schema: Sequence[dict[str, Any]], text: str, values: list[Any], spans: dict[str, str]
) -> bool:
    for f in schema:
        # a string value's digits, as in `Unit 4 Builders`, are the value's own
        if f["type"] == "string" and spans.get(f["name"]):
            text = text.replace(spans[f["name"]], " ")
    stated = [(f["type"], v) for f, v in zip(schema, values, strict=True) if v is not None]
    dates = {v for kind, v in stated if kind == "date"}
    numbers = {float(v) for kind, v in stated if kind == "number"}
    if dates and any(day not in dates for day, _ in dates_in(text)):
        return True
    return bool(numbers) and any(n not in numbers for n in numbers_in(text))

"""JSON equality with sorted keys, the rule `child.encode` shares, and the
tolerance a case may carry over it."""

import json
import math

from climb.schema import CaseRule, Json, Tolerance


def as_json(value: Json) -> str:
    return json.dumps(value, sort_keys=True)


def weighs(value: Json) -> int:
    """What a value costs on disk, as the case ceiling counts it."""
    return len(as_json(value).encode())


def agrees(one: Json, other: Json, tolerance: Tolerance | None = None) -> bool:
    if tolerance is None:
        return as_json(one) == as_json(other)
    return _close(one, other, tolerance)


def deciding_rule(tolerance: Tolerance | None, *, unordered: bool = False) -> CaseRule:
    """The comparison `agrees` makes under these settings."""
    if unordered:
        return CaseRule.UNORDERED if tolerance is None else CaseRule.UNORDERED_CLOSE
    return CaseRule.EQUAL if tolerance is None else CaseRule.CLOSE


def _close(one: Json, other: Json, tolerance: Tolerance) -> bool:
    # a bool is an int to Python, and `True` and `1` stay two answers
    if _number(one) and _number(other):
        return math.isclose(one, other, rel_tol=tolerance.relative, abs_tol=tolerance.absolute)  # type: ignore[arg-type]
    if isinstance(one, list) and isinstance(other, list):
        return len(one) == len(other) and all(
            _close(a, b, tolerance) for a, b in zip(one, other, strict=True)
        )
    if isinstance(one, dict) and isinstance(other, dict):
        return one.keys() == other.keys() and all(
            _close(one[key], other[key], tolerance) for key in one
        )
    return as_json(one) == as_json(other)


def _number(value: Json) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)

import math
from typing import Any

import pytest
from pydantic import ValidationError

from climb.lab.scoring import NO_ANSWER, Scoring

NOTE = (
    "The tank at Elm Yard holds 2.4 m of water, above its mark of 1.9 m. It was painted on "
    "4 May.\n\nThe new lid costs 12,500 crowns. " + "Nothing else was seen. " * 20
)
LEVEL = "The tank at Elm Yard holds 2.4 m of water, above its mark of 1.9 m."
NULLS = {"value": {"null": True}, "quote": {"null": True}}


def scoring(*cases: dict[str, Any], judges=("value", "quote", "null")) -> Scoring:
    """The cases, then others that give each requirement something to judge."""
    filler = [
        {"value": {"text": ["2.4 m"]}, "quote": {"quote_from": "note", "fact": "2.4 m"}},
        *[NULLS] * 9,
    ]
    held = [*cases, *({"fields": each} for each in filler)][:10]
    return Scoring.model_validate(
        {
            "judges": [{"judges": each} for each in judges],
            "cases": [{"inputs": {"note": NOTE}} | each for each in held],
        }
    )


def whole(rule: dict[str, Any], given: object) -> bool:
    """Whether an answer that is one value passes its rule."""
    held = scoring(*[{"answer": rule}] * 10, judges=["answer"])
    return held.missed(held.cases[0], given) == []


def missed(given: object, at: int = 0) -> list[int]:
    held = scoring()
    return held.missed(held.cases[at], given)


@pytest.mark.parametrize(
    "value", ["2.4 m", " **2.4 m**. ", "2.4\u202fm", "\u201c2.4 M\u201d", "2.4 m\u200b"]
)
def test_a_value_copied_with_other_marks_is_right(value):
    assert missed({"value": value, "quote": LEVEL}) == []


@pytest.mark.parametrize(
    "value",
    [
        NOTE, LEVEL, "2.4 m, 1.9 m, 12,500 crowns, 4 May", "2.4 or 1.9 m", "2.4 km", "12.4 m",
        "2.45 m", "-2.4 m", "not 2.4 m", "2.4", "1.9 m", "", None, 2.4, ["2.4 m"],
    ],
)  # fmt: skip
def test_a_value_that_only_holds_the_right_one_is_wrong(value):
    assert missed({"value": value, "quote": LEVEL}) == [0]


@pytest.mark.parametrize(
    "quote",
    ["holds 2.4 m of water", LEVEL.rstrip("."), LEVEL.replace("tank at", "**tank**\n at"), "2.4 m"],
)
def test_a_quote_is_a_short_part_of_the_source_with_its_fact(quote):
    assert missed({"value": "2.4 m", "quote": quote}) == []


@pytest.mark.parametrize(
    ("quote", "why"),
    [
        (NOTE, "too_long"),
        ("A tank at Elm Yard holds 2.4 m of water", "not_exact"),
        ("The new lid costs 12,500 crowns.", "no_fact"),
        (LEVEL, None),
        (None, None),
    ],
)
def test_a_wrong_quote_says_why(quote, why):
    held = scoring()
    found = held.quotes(held.cases[0], {"value": "2.4 m", "quote": quote})
    assert found == ({} if why is None else {"quote": why})


@pytest.mark.parametrize(
    "quote",
    [NOTE, "a", "", None, "The note says 2.4 m.", "The new lid costs 12,500 crowns.", ["2.4 m"]],
)
def test_any_other_quote_is_wrong(quote):
    assert missed({"value": "2.4 m", "quote": quote}) == [1]


def test_null_is_right_only_where_it_is_expected_and_given():
    """A field left out would let a function that answers nothing pass."""
    assert missed({"value": None, "quote": None}, at=1) == []
    for given in (
        {"value": None, "quote": LEVEL}, {"value": None}, {}, None, "null", NO_ANSWER,
        {"value": "null", "quote": "null"}, {"value": "Not in the note", "quote": None},
    ):  # fmt: skip
        assert missed(given, at=1) == [2]
    # null where a value is expected is a miss of the value
    assert missed({"value": None, "quote": None}) == [0, 1]


@pytest.mark.parametrize("given", [NO_ANSWER, None, "2.4 m", [], {}])
def test_no_answer_misses_every_requirement_of_its_case(given):
    assert missed(given) == [0, 1]


@pytest.mark.parametrize(
    ("given", "right"),
    [
        (170, True), (170.0, True), ("170", True), ("170 hours", True), ("**170.0 Hours**.", True),
        (171, False), ("170 bar", False), ("1700", False), ("17", False), ("170, or 171", False),
        ("about 170", False), ("170 hours and 5 minutes", False), (True, False),
        (math.nan, False), (math.inf, False), (None, False), ([170], False), (NO_ANSWER, False),
    ],
)  # fmt: skip
def test_a_number_is_alone_or_with_its_unit(given, right):
    assert whole({"number": 170, "units": ["hours"]}, given) is right


@pytest.mark.parametrize("given", [12500, "12,500", "12 500", "12500.0"])
def test_a_number_can_group_its_thousands(given):
    assert whole({"number": 12500}, given)


def test_true_is_no_number():
    assert not whole({"number": 1}, True)


@pytest.mark.parametrize(
    ("given", "right"), [(39.9, True), (39.92, True), (40.0, False), (39.8, False)]
)
def test_a_rounded_number_is_compared_with_the_exact_one(given, right):
    assert whole({"number": 39.91612856, "within": 0.05}, given) is right


def test_the_edge_of_the_difference_allowed_is_inside():
    """19.3 - 19.25 is a little over 0.05 as a float."""
    assert whole({"number": 19.25, "within": 0.05}, 19.3)


@pytest.mark.parametrize(
    ("case", "judges", "said"),
    [
        ({"fields": NULLS, "answer": {"null": True}}, None, "one of the two"),
        ({}, None, "one of the two"),
        ({"fields": {"value": {"regex": "2"}}}, None, "needs one of text, number"),
        ({"fields": {"value": {"text": [" * "]}}}, None, "the expected value fails its own rule"),
        ({"fields": {"value": {"number": math.nan}}}, None, "finite"),
        (
            {"fields": {"quote": {"quote_from": "note", "fact": "2.5 m"}}},
            None,
            "the expected quote fails its own rule",
        ),
        (
            {"fields": {"quote": {"quote_from": "gone", "fact": "2.4 m"}}},
            None,
            "the expected quote fails its own rule",
        ),
        ({"fields": {"unit": {"text": ["m"]}}}, None, "no requirement judges unit"),
        ({"fields": NULLS}, ("value", "quote", "null", "unit"), "a requirement judges: unit"),
        ({"fields": NULLS}, ("value", "quote", "null", "value"), "judge the same"),
    ],
)
def test_a_wrong_case_is_refused(case, judges, said):
    with pytest.raises(ValidationError, match=said):
        scoring(case, judges=judges or ("value", "quote", "null"))


def test_nulls_count_under_their_field_where_no_requirement_is_about_them():
    held = scoring(judges=("value", "quote"))
    assert held.missed(held.cases[1], {"value": "2.4 m", "quote": None}) == [0]

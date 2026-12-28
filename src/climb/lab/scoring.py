"""Whether an answer to a challenge's case is right:
`docs/architecture/content-repo/challenge-cases.md`."""

import re
import unicodedata
from typing import Annotated, Literal, Self, cast

from pydantic import (
    BaseModel,
    ConfigDict,
    Discriminator,
    Field,
    FiniteFloat,
    JsonValue,
    NonNegativeFloat,
    Tag,
    model_validator,
)

from climb.schema.lab import QuoteMiss

CASES = 10
# a model can answer differently on each run
RIGHT = 9
QUOTE_CHARS = 200
# what a requirement judges, where it is about every null expected
NULLS = "null"
# what a requirement judges, where a case expects one value and no fields
ANSWER = "answer"

# no answer came, or it was too long to be kept whole. None is an answer
NO_ANSWER = object()

type Inputs = dict[str, JsonValue]


class Authored(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class AnyRule(Authored):
    @property
    def expected(self) -> list[str]:
        """The texts written in the rule, which have to pass it."""
        return []

    @property
    def shown(self) -> JsonValue:
        """The expected value as a report shows it."""
        return next(iter(self.expected), None)


class TextRule(AnyRule):
    text: list[str] = Field(min_length=1)

    @property
    def expected(self) -> list[str]:
        return self.text

    def passes(self, given: object, inputs: Inputs) -> bool:
        return isinstance(given, str) and plain(given) in map(plain, self.text)


class NumberRule(AnyRule):
    """`units` are those a text may name after the number."""

    number: FiniteFloat
    within: NonNegativeFloat = 0.0
    units: list[str] = []

    @property
    def shown(self) -> float:
        return int(self.number) if self.number.is_integer() else self.number

    def passes(self, given: object, inputs: Inputs) -> bool:
        if isinstance(given, str):
            found = NUMBER.fullmatch(plain(given))
            if found is None or found[2] not in ("", *map(plain, self.units)):
                return False
            given = float(re.sub("[, ]", "", found[1]))
        if isinstance(given, bool) or not isinstance(given, int | float):
            return False
        # the margin covers what a float cannot hold, as in 19.3 - 19.25
        return abs(given - self.number) <= self.within + 1e-9


class QuoteRule(AnyRule):
    """`quote_from` names the input quoted, and `fact` what the quote holds."""

    quote_from: str
    fact: str

    @property
    def expected(self) -> list[str]:
        return [self.fact]

    @property
    def shown(self) -> JsonValue:
        # the fact alone would read as the whole quote
        return {"quote_with": self.fact, "from": self.quote_from}

    def passes(self, given: object, inputs: Inputs) -> bool:
        return isinstance(given, str) and self.miss(given, inputs) is None

    def miss(self, given: str, inputs: Inputs) -> QuoteMiss | None:
        if len(given) > QUOTE_CHARS:
            return QuoteMiss.TOO_LONG
        source, quote = inputs.get(self.quote_from), plain(given)
        if not isinstance(source, str) or quote not in plain(source):
            return QuoteMiss.NOT_EXACT
        return None if plain(self.fact) in quote else QuoteMiss.NO_FACT


class NullRule(AnyRule):
    null: Literal[True]

    def passes(self, given: object, inputs: Inputs) -> bool:
        return given is None


def _kind(authored: object) -> str | None:
    """The key that tells one rule from another."""
    held = vars(authored) if isinstance(authored, AnyRule) else authored
    if not isinstance(held, dict):
        return None
    return next((each for each in ("text", "number", "quote_from", "null") if each in held), None)


type Rule = Annotated[
    Annotated[TextRule, Tag("text")]
    | Annotated[NumberRule, Tag("number")]
    | Annotated[QuoteRule, Tag("quote_from")]
    | Annotated[NullRule, Tag("null")],
    Discriminator(
        _kind,
        custom_error_type="rule",
        custom_error_message="needs one of text, number, quote_from and null",
    ),
]


class Case(Authored):
    """`answer` is the rule of the whole answer, and `fields` those of its
    fields."""

    inputs: Inputs
    answer: Rule | None = None
    fields: dict[str, Rule] = {}

    @model_validator(mode="after")
    def _right_by_its_own_rules(self) -> Self:
        if (self.answer is None) == (not self.fields):
            raise ValueError("a case expects an answer or its fields, one of the two")
        for name, rule in self.rules.items():
            if not all(plain(each) and rule.passes(each, self.inputs) for each in rule.expected):
                raise ValueError(f"the expected {name} fails its own rule")
        return self

    @property
    def rules(self) -> dict[str, Rule]:
        return self.fields if self.answer is None else {ANSWER: self.answer}

    @property
    def expected(self) -> JsonValue:
        if self.answer is not None:
            return self.answer.shown
        return {name: rule.shown for name, rule in self.fields.items()}


class Judge(Authored):
    """What one requirement judges: a field, `answer` or `null`, or the most
    cases that may call the large model."""

    judges: str | None = None
    large_model_cases: Annotated[int, Field(ge=0, lt=CASES)] | None = None

    @model_validator(mode="after")
    def _one_of_the_two(self) -> Self:
        if (self.judges is None) == (self.large_model_cases is None):
            raise ValueError("a requirement judges one thing")
        return self


class Scoring(Authored):
    """`judges` follows the order of the challenge's requirements."""

    judges: list[Judge]
    cases: list[Case] = Field(min_length=CASES, max_length=CASES)

    @model_validator(mode="after")
    def _all_judged(self) -> Self:
        named = [each.judges for each in self.judges if each.judges is not None]
        if len(set(named)) < len(named) or len(self.judges) - len(named) > 1:
            raise ValueError("two requirements judge the same")
        met = {
            self._judged_by(name, rule) for each in self.cases for name, rule in each.rules.items()
        }
        if idle := [name for name in named if named_at(self.judges, name) not in met]:
            raise ValueError(f"no case expects what a requirement judges: {', '.join(idle)}")
        return self

    @property
    def limit(self) -> tuple[int, int] | None:
        """The requirement on the large model by its place, and its limit."""
        limits = (
            (at, each.large_model_cases)
            for at, each in enumerate(self.judges)
            if each.large_model_cases is not None
        )
        return next(limits, None)

    def missed(self, case: Case, given: object) -> list[int]:
        """The requirements an answer missed, by their place. None is right."""
        held = _fields(case, given)
        return sorted(
            {
                self._judged_by(name, rule)
                for name, rule in case.rules.items()
                if not rule.passes(held.get(name, NO_ANSWER), case.inputs)
            }
        )

    def quotes(self, case: Case, given: object) -> dict[str, QuoteMiss]:
        """Why each wrong quote of an answer was wrong, by its field."""
        held = _fields(case, given)
        found = {
            name: rule.miss(quote, case.inputs)
            for name, rule in case.rules.items()
            if isinstance(rule, QuoteRule) and isinstance(quote := held.get(name), str)
        }
        return {name: miss for name, miss in found.items() if miss is not None}

    def _judged_by(self, name: str, rule: Rule) -> int:
        at = named_at(self.judges, NULLS) if isinstance(rule, NullRule) else None
        at = named_at(self.judges, name) if at is None else at
        if at is None:
            raise ValueError(f"no requirement judges {name}")
        return at


def _fields(case: Case, given: object) -> dict[str, object]:
    whole = {ANSWER: given} if case.answer is not None else given
    return cast("dict[str, object]", whole) if isinstance(whole, dict) else {}


def named_at(judges: list[Judge], name: str) -> int | None:
    return next((at for at, each in enumerate(judges) if each.judges == name), None)


NUMBER = re.compile(r"([+-]?(?:\d{1,3}(?:[, ]\d{3})+|\d+)(?:\.\d+)?) ?(.*)")
# curly quotes to straight, each dash to a hyphen, no zero-width space
SAME = str.maketrans("\u2019\u201c\u201d\u2010\u2012\u2013\u2212", '\'""----', "\u200b*_`")


def plain(text: str) -> str:
    """A text without what a model adds or changes as it copies one: markdown,
    spacing, the kind of dash or quote mark, capitals and a last full stop."""
    text = unicodedata.normalize("NFKC", text).translate(SAME)
    return re.sub(r"\s+", " ", text).strip(" \"'").removesuffix(".").strip(" \"'").casefold()

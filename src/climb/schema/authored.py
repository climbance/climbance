"""The authored structure a content row holds as JSONB, typed so the seed
refuses a malformed one: `database/README.md`."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

LETTERS = "ABCDEFGH"
LEVELS = (0, 1, 2, 3)

Text = Annotated[str, StringConstraints(strip_whitespace=False, min_length=1, pattern=r"\S")]


class Authored(BaseModel):
    # a field the format does not know is a typo the seed would store unread
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class Detail(Authored):
    """How a question's answer works, shown on request after an answer."""

    mechanism: Text
    example: Text | None = None
    # six: a module written by concept derives them from its misconceptions
    pitfalls: list[Text] | None = Field(default=None, min_length=1, max_length=6)
    versions: Text | None = None
    diagram: Text | None = None


class ChoiceBody(Authored):
    choices: list[str]
    answer: list[str]  # letters into `choices`, more than one for a multi-select
    why: list[str]  # one line per choice, in the same order
    explain: str
    detail: Detail
    # a module written by concept: the concept the question tests, and each
    # wrong choice's letter to the misconception it embodies, by its id
    concept: str | None = None
    misconception: dict[str, str] | None = None
    # derived: each of those letters to its misconception's text
    misconception_text: dict[str, str] | None = None

    @model_validator(mode="after")
    def _choices_and_their_answer(self) -> ChoiceBody:
        n = len(self.choices)
        if not 3 <= n <= len(LETTERS):
            raise ValueError(f"{n} choices")
        if len(self.why) != n:
            raise ValueError(f"{len(self.why)} why for {n} choices")
        answer = self.answer
        if (
            not answer
            or len(set(answer)) != len(answer)
            or any(a not in LETTERS[:n] for a in answer)
        ):
            raise ValueError(f"bad answer {answer!r}")
        return self


class ShortBody(Authored):
    accept: list[str]  # the first is canonical
    case: bool = False
    explain: str
    detail: Detail
    concept: str | None = None

    @model_validator(mode="after")
    def _something_accepted(self) -> ShortBody:
        if not self.accept:
            raise ValueError("empty accept")
        return self


class OpenBody(Authored):
    """An open question's key and its traps."""

    key: list[Text]
    traps: list[Text] = Field(default_factory=list[str])
    explain: str | None = None
    detail: Detail | None = None
    key_detail: list[Text] | None = None
    traps_detail: list[Text] | None = None
    concept: str | None = None

    @model_validator(mode="after")
    def _points_and_their_details(self) -> OpenBody:
        if not 2 <= len(self.key) <= 6:
            raise ValueError("key must be a list of 2-6 non-empty points")
        if len(self.traps) > 3:
            raise ValueError("traps must be a list of 0-3 non-empty strings")
        for name, details, parent in (
            ("key_detail", self.key_detail, self.key),
            ("traps_detail", self.traps_detail, self.traps),
        ):
            if details is None:
                continue
            if len(details) != len(parent):
                raise ValueError(f"{name} must have one non-empty string per item ({len(parent)})")
            if any(len(one.strip().splitlines()) > 3 for one in details):
                raise ValueError(f"{name} items must be at most 3 lines")
        return self


type Body = ChoiceBody | ShortBody | OpenBody


class Edge(Authored):
    needs: str = Field(alias="from")  # the subtopic that needs
    to: str
    offset: int = Field(default=0, ge=0)


class GraphSettings(Authored):
    """A module's prerequisite graph. Its lessons are rows of their own."""

    format: Literal[1, 2] = 1
    match_up_to: int = Field(default=1, ge=0, le=3)
    released_level: int = Field(default=0, strict=True, ge=0, le=3)
    needs: dict[str, list[str]] = Field(default_factory=dict[str, list[str]])
    edge: list[Edge] = Field(default_factory=list[Edge])

    def edges(self) -> list[tuple[str, str, int]]:
        return [(f, to, 0) for f, tos in self.needs.items() for to in tos] + [
            (one.needs, one.to, one.offset) for one in self.edge
        ]

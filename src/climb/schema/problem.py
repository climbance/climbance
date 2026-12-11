import re
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, model_validator

from climb.schema.authored import Text
from climb.schema.provenance import MachineProvenance
from climb.schema.target import one_target


class ProblemDifficulty(StrEnum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class ProblemStatus(StrEnum):
    CREATED = "created"  # written and verified; served, since no gate over the corpus exists yet
    RETIRED = "retired"  # no longer served; `retired_reason` says why


class RetirementReason(StrEnum):
    DEFECTIVE = "defective"  # its cases decide something else; its attempts leave mastery
    COPIED = "copied"  # the screen named a published problem; its attempts stay


def slug_stem(title: str) -> str:
    """Postgres resolves collisions on this stem when the row lands."""
    words = re.sub(r"[^A-Za-z0-9]+", "-", title).strip("-").lower()
    return words[:100].rstrip("-") or "problem"


class Problem(MachineProvenance):
    id: str
    title: str
    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")
    techniques: list[str] = Field(
        default_factory=list[str]
    )  # read off the canonicals; re-derivable
    difficulty: ProblemDifficulty | None = None
    statement: Text  # what the problem asks; matching reads it
    # The target: what the generator was told, never a claim that the problem
    # exercises nothing else. One of the two, by the kind the target named.
    # The template arm makes the first template match provenance
    target_template_id: str | None = Field(default=None, min_length=1)
    target_technique: str | None = Field(default=None, min_length=1)
    status: ProblemStatus = ProblemStatus.CREATED
    # A field rather than a record of its own, unlike a self-label or a claim:
    # nothing but a by-hand pass ever retires a problem.
    retired_reason: RetirementReason | None = None

    @property
    def served(self) -> bool:
        # every status but retirement, since no gate stands between landing and
        # serving until the corpus is gated. The serving call, the candidates
        # and the gap report read this one rule
        return self.status is not ProblemStatus.RETIRED

    @property
    def defective(self) -> bool:
        # by reason rather than by status: `api/problems.md` leaves room for a
        # retirement whose attempts are kept
        return self.retired_reason is RetirementReason.DEFECTIVE

    @model_validator(mode="after")
    def _provenance_required(self) -> Problem:
        self.check_provenance(True)
        return self

    @model_validator(mode="after")
    def _one_target(self) -> Problem:
        one_target(self.target_template_id, self.target_technique)
        # the generator was always told something: a problem names what it was
        # written for, where a site outcome before landing may not
        if self.target_template_id is None and self.target_technique is None:
            raise ValueError("a problem names its target: a template or a technique")
        return self

    @model_validator(mode="after")
    def _retirement_names_its_reason(self) -> Problem:
        """Rejects a retired problem with no reason, and a reason on one that
        is still served."""
        retired = self.status is ProblemStatus.RETIRED
        if retired and self.retired_reason is None:
            raise ValueError("a retired problem names its retired_reason")
        if not retired and self.retired_reason is not None:
            raise ValueError(f"a {self.status} problem carries no retired_reason")
        return self


class ProblemHead(BaseModel):
    """A problem as a ladder and the pick read it, without its statement and
    provenance: a request reads a head per candidate, and the rows a page
    shows alone whole. Validated from a `Problem` by its attributes."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    slug: str
    techniques: list[str] = []
    difficulty: ProblemDifficulty | None = None
    target_template_id: str | None = None
    status: ProblemStatus = ProblemStatus.CREATED
    retired_reason: RetirementReason | None = None

    @property
    def served(self) -> bool:
        return self.status is not ProblemStatus.RETIRED

    @property
    def defective(self) -> bool:
        return self.retired_reason is RetirementReason.DEFECTIVE

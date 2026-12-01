"""An AI task, its cases and gradings, and the AI draft it is written as:
`cli/ai-task-generation/` and `concepts/ai-task-grading.md`."""

from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field, model_validator

from climb.schema.call import Call
from climb.schema.configuration import Configuration
from climb.schema.provenance import MachineProvenance


class AISet(StrEnum):
    VISIBLE = "visible"
    HIDDEN = "hidden"


class AITaskKind(StrEnum):
    RETRIEVAL = "retrieval"
    EXTRACTION = "extraction"


class AITaskStatus(StrEnum):
    CREATED = "created"
    RETIRED = "retired"


class AIWritingState(StrEnum):
    """How far an AI task has been written, in the order
    `cli/ai-task-generation/states.md` gives; `landed` is where `AITaskStatus`
    starts."""

    DRAFTED = "drafted"
    CASED = "cased"
    SLICED = "sliced"
    CONFIRMED = "confirmed"
    GRADED = "graded"
    LANDED = "landed"
    REJECTED = "rejected"  # terminal; `gate` says what reached it


class AIGate(StrEnum):
    NO_VALUE = "no_value"  # no planted fact sits inside its document
    TOO_FEW = "too_few"  # a slice short of its count after the last query pass
    NOT_SEPARATED = "not_separated"  # the two components' lead is under two half-widths
    OVER_BUDGET = "over_budget"  # the reference spent over a token budget


class AICallSite(StrEnum):
    CORPUS = "corpus"
    QUERIES = "queries"
    KEY = "key"


class Component(StrEnum):
    REFERENCE = "reference"
    BASELINE = "baseline"


class AITask(BaseModel):
    id: str
    created_at: datetime
    status: AITaskStatus = AITaskStatus.CREATED
    kind: AITaskKind
    writing_id: str = Field(min_length=1)
    setting: str = Field(min_length=1)
    interface: str
    metric: str
    metric_params: dict[str, int]
    interface_params: dict[str, int]
    bar: float
    floors: dict[str, float]
    # each document's text by its id, read in id order by every grading. Empty
    # on an extraction task, whose documents are its cases' inputs
    documents: dict[str, str]
    # the fields an extraction task's component fills; none on another kind
    extraction_schema: list[dict[str, Any]] | None = None
    # the split's seed: the same cases and seed give the same split
    seed: int
    visible_share: float = Field(gt=0, lt=1)
    # each fixed component as it was graded, so a later edit moves nothing
    reference_code: str
    baseline_code: str
    # the local models' pins the gradings were measured under
    models: dict[str, str]
    # the hosted model answering `generate`; none refuses every such call
    generation: Configuration | None = None
    # the most tokens a case, and the indexing pass, may spend; none is no
    # budget: `concepts/ai-task-grading.md`
    token_budget: int | None = Field(default=None, gt=0)
    index_budget: int | None = Field(default=None, gt=0)


class AITaskCase(BaseModel):
    id: str
    ai_task_id: str
    position: int = Field(ge=0)
    input: str = Field(min_length=1)
    expected: list[str] = Field(min_length=1)
    slice: str
    set: AISet


class AIGrading(BaseModel):
    """One harness run of one component on one set. A landing stores two per
    component and set, which the gate requires to be identical."""

    id: str
    created_at: datetime
    ai_task_id: str
    component: Component
    set: AISet
    run: int = Field(ge=0)
    score: float
    slice_scores: dict[str, float]
    under_floor: list[str]
    passed: bool
    # the mean and the most tokens per case, the indexing pass's, and the cases
    # over the token budget; none on a grading from before tokens were counted
    tokens: float | None = None
    most_tokens: int | None = None
    index_tokens: int | None = None
    over_budget: int | None = None


class AIDecisionMeasure(BaseModel):
    """The reference graded on the hidden set with one stage kept and removed,
    a design decision's key: `concepts/ai-activities/design-decisions.md`."""

    id: str
    created_at: datetime
    ai_task_id: str
    stage: str
    kept_score: float
    removed_score: float
    # the mean model inputs per hidden case
    kept_cost: float
    removed_cost: float
    # the 95% paired interval on each case's score, removed minus kept
    score_low: float
    score_high: float
    # removing the stage dropped the score beyond the interval; stored as
    # decided, so a later rule moves no key
    kept_wins: bool


class AITaskVariant(BaseModel):
    """A working component and its copy with one planted fault, graded on the
    hidden set once the task landed: `concepts/ai-task-grading.md`."""

    id: str
    created_at: datetime
    ai_task_id: str
    name: str = Field(min_length=1)
    # the slice the fault was planted to fail: the clean form clears its
    # floor there and the variant does not
    slice: str
    code: str = Field(min_length=1)
    clean_code: str = Field(min_length=1)
    score: float
    slice_scores: dict[str, float]
    clean_score: float
    clean_slice_scores: dict[str, float]


class PlantedFact(BaseModel):
    document_id: str
    text: str = Field(min_length=1)


class AIDraftCase(BaseModel):
    """One query as the AI draft holds it, with the verdicts the steps gave."""

    fact: int = Field(ge=0)  # its position in the draft's facts
    aim: str  # the slice the query site was asked for; the slice is code's
    input: str = Field(min_length=1)
    query_call_id: str
    # the document the key site named; none before it read the case, and
    # where it named none
    named: str | None = None
    key_call_id: str | None = None
    dropped: str | None = None  # why the case left the set


class ExtractionDocument(BaseModel):
    """One extraction document as the AI draft holds it: a case once kept."""

    shape: str  # the slice the corpus site was asked for; the slice is code's
    text: str = Field(min_length=1)
    # each field's value as JSON, `null` where absent, in the schema's order
    key: list[str]
    # each stated field's text as the document writes it
    spans: dict[str, str]
    corpus_call_id: str
    # the key site's reading, in the key's form; none before it read one
    named: list[str] | None = None
    key_call_id: str | None = None
    dropped: str | None = None  # why the document left the set


class LandingCall(BaseModel):
    call: Call
    request: str = Field(min_length=1)


class AIDraft(BaseModel):
    """An AI task being written. Working state, revised as it moves, and
    cleared by nothing: a landed AI draft names its task."""

    id: str  # the writing id
    state: AIWritingState
    gate: AIGate | None = None
    kind: AITaskKind = AITaskKind.RETRIEVAL
    seed: int
    token_budget: int | None = Field(default=None, gt=0)
    index_budget: int | None = Field(default=None, gt=0)
    setting: str = ""
    documents: list[dict[str, str]] = Field(default_factory=list[dict[str, str]])
    facts: list[PlantedFact] = Field(default_factory=list[PlantedFact])
    cases: list[AIDraftCase] = Field(default_factory=list[AIDraftCase])
    query_passes: int = 0
    # an extraction draft's schema and documents, in place of facts and cases
    extraction_schema: list[dict[str, Any]] = Field(default_factory=list[dict[str, Any]])
    document_kind: str = ""  # what an extraction draft's documents are, in a line
    extraction: list[ExtractionDocument] = Field(default_factory=list[ExtractionDocument])
    corpus_call_ids: list[str] = Field(default_factory=list[str])
    # the server's gradings once the grading step answered, read by the gate
    gradings: list[AIGrading] = Field(default_factory=list[AIGrading])
    landing_calls: list[LandingCall] | None = None
    held: str | None = None  # why a resume is needed, where the run stopped short
    ai_task_id: str | None = None

    @model_validator(mode="after")
    def _states(self) -> AIDraft:
        if (self.state is AIWritingState.REJECTED) != (self.gate is not None):
            raise ValueError("a rejection names its gate, and only a rejection")
        if (self.state is AIWritingState.LANDED) != (self.ai_task_id is not None):
            raise ValueError("a landing names its task, and only a landing")
        return self


class AISiteOutcome(MachineProvenance):
    """What one AI task site left on one writing. Kept apart from a problem's
    `SiteOutcome`, whose counters are the mutation loop's and the search's."""

    id: str
    created_at: datetime
    site: AICallSite
    writing_id: str = Field(min_length=1)
    ai_task_id: str | None = None  # only where the writing landed
    gate: AIGate | None = None
    detail: str = ""
    calls: int = Field(default=1, ge=1)  # a site asked once per batch
    dropped: int = 0  # cases this site's answer dropped

    @model_validator(mode="after")
    def _provenance_required(self) -> AISiteOutcome:
        self.check_provenance(True)
        return self


__all__ = [
    "AICallSite",
    "AIDecisionMeasure",
    "AIDraft",
    "AIDraftCase",
    "AIGate",
    "AIGrading",
    "AISet",
    "AISiteOutcome",
    "AITask",
    "AITaskCase",
    "AITaskKind",
    "AITaskStatus",
    "AITaskVariant",
    "AIWritingState",
    "Component",
    "ExtractionDocument",
    "PlantedFact",
]

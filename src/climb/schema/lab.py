from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, JsonValue


class PartKind(StrEnum):
    INPUT = "input"
    WORKER = "worker"


class LabPart(BaseModel):
    """`id` stays through a rename, and other records name the part by it."""

    model_config = ConfigDict(frozen=True)

    id: str
    name: str


class WorkerInput(BaseModel):
    """A parameter of a worker's function. One with a default is `optional`."""

    model_config = ConfigDict(frozen=True)

    name: str
    optional: bool = False


class LabWorker(LabPart):
    """`code` and `inputs` are those of the worker's revision."""

    worker_revision: int
    code: str
    inputs: list[WorkerInput]


class CopiedFrom(BaseModel):
    """The worker a copy was made from, and its revision then."""

    model_config = ConfigDict(frozen=True)

    worker: str
    revision: int


class LabWorkerRevision(BaseModel):
    """One code a worker had applied. `revision` counts from 1 for each
    worker."""

    model_config = ConfigDict(frozen=True)

    lab_id: str
    worker: str
    revision: int
    created_at: datetime
    code: str
    inputs: list[WorkerInput]
    # on the first revision of a copy
    copied: CopiedFrom | None = None


class LabConnection(BaseModel):
    """`source` is a system input, or a worker whose output is passed. Both
    ends are ids, and `input` a parameter's name."""

    model_config = ConfigDict(frozen=True)

    source: str
    worker: str
    input: str


class LabConnections(BaseModel):
    """`output` is the worker whose output is the answer, or none."""

    model_config = ConfigDict(frozen=True)

    connections: list[LabConnection]
    output: str | None


class InputKind(StrEnum):
    """How an input's text is read."""

    TEXT = "text"
    JSON = "json"


class EditedWorker(LabWorker):
    """`draft` is the code as typed, which may not load."""

    draft: str
    # counted up by each saved edit
    draft_version: int


class LabInput(LabPart):
    """`text` is as typed, so it may not be readable as its kind yet."""

    text: str
    kind: InputKind
    version: int


class Place(BaseModel):
    """The centre of a part on the canvas, in steps of its grid."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    x: int = Field(ge=-10_000, le=10_000)
    y: int = Field(ge=-10_000, le=10_000)


class LabPlaces(BaseModel):
    """Each part's place by its id. A part no page has placed yet is absent."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    parts: dict[str, Place] = {}
    answer: Place | None = None


# a stored lab names its scenario by this, so it never changes
OPEN_LAB_ID = "open-lab"


class Lab(BaseModel):
    """One lab of a user, as it is now. `scenario` is the id of the one it was
    created from."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    user_id: str
    scenario: str = OPEN_LAB_ID
    # none on the lab a first visit created
    client_id: str | None = None
    # the worker whose output is the answer, or none
    output: str | None = None
    # the simulated time its last recorded step happened at
    clock: float = 0
    workers: list[EditedWorker]
    inputs: list[LabInput]
    connections: list[LabConnection]
    places: LabPlaces = LabPlaces()


class LabChallenge(BaseModel):
    """A seeded challenge. `system` names its parts by name, and is read
    through `climb.lab.system`."""

    model_config = ConfigDict(frozen=True)

    id: str
    title: str
    description: str
    goal: str
    requirements: list[str] = []
    system: dict[str, Any]
    inputs: dict[str, Any]
    # the inputs of each worker's code, by the worker's name
    worker_inputs: dict[str, list[WorkerInput]]
    # the cases of its check and what each requirement judges, read through
    # `climb.lab.scoring`. A draft can have none
    scoring: dict[str, Any] | None = None
    # shown to the author alone
    draft: bool
    # its place in the authored order
    position: int
    # its folder is gone: no longer offered, and kept for the labs it started
    retired: bool


class LabRevision(BaseModel):
    """One fixed version of a learner's system. `revision` is its hash."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    lab_id: str
    revision: str
    inputs: list[LabPart]
    output: str | None = None
    workers: list[LabWorker]
    connections: list[LabConnection]


class RequestState(StrEnum):
    RUNNING = "running"
    FINISHED = "finished"
    FAILED = "failed"
    CANCELLED = "cancelled"
    # the server stopped, or the sandbox answered nothing
    INTERRUPTED = "interrupted"


class OperationState(StrEnum):
    # its inputs are on their way, or it waits for the compute unit
    RECEIVING = "receiving"
    WORKING = "working"
    FINISHED = "finished"
    FAILED = "failed"
    CANCELLED = "cancelled"
    INTERRUPTED = "interrupted"


class LabOperation(BaseModel):
    """`started` and `ended` are simulated time, on the lab's clock."""

    model_config = ConfigDict(frozen=True)

    id: str
    revision_id: str
    worker: str
    state: OperationState
    started: float | None = None
    ended: float | None = None
    error: str | None = None


class LabValue(BaseModel):
    """Given to the request by the input `part_id`, or returned by an operation.
    `cut_from` is the full size in bytes, where a part is kept."""

    model_config = ConfigDict(frozen=True)

    id: str
    operation_id: str | None = None
    part_id: str | None = None
    value: Any
    cut_from: int | None = None


class LabDelivery(BaseModel):
    """To one input of an operation, or to the answer where none is named."""

    model_config = ConfigDict(frozen=True)

    id: str
    value_id: str
    operation_id: str | None = None
    input: str | None = None
    sent: float
    arrives: float


class Tier(StrEnum):
    """The choice of model a worker's code names in each call."""

    SMALL = "small"
    LARGE = "large"


class CallState(StrEnum):
    WAITING = "waiting"
    ANSWERED = "answered"
    # the worker's code received an error
    FAILED = "failed"
    # the operation ended before the reply came
    UNANSWERED = "unanswered"


# the JSON a call asked for: any, or by the schema of the worker's class
type Expects = Literal[True] | dict[str, JsonValue]


class LabModelCall(BaseModel):
    """One operation's use of a call in the call log. `sent` and `due` are
    simulated time, and `error` is as the worker's code received it."""

    model_config = ConfigDict(frozen=True)

    call_id: str
    operation_id: str
    tier: Tier
    sent: float
    due: float
    state: CallState
    error: str | None = None
    # whether a failure was the provider's. None on a call that did not fail,
    # and on one recorded before this was
    provider_failed: bool | None = None
    # none for a call that asked for text
    expects: Expects | None = None


class LabRequest(BaseModel):
    """One request through a lab: `api/lab-requests.md`."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    lab_id: str
    # minted by the page, so a repeated send is recorded once
    client_id: str
    revision_id: str
    state: RequestState
    started: float
    ended: float | None = None
    operations: list[LabOperation]
    values: list[LabValue]
    deliveries: list[LabDelivery]
    model_calls: list[LabModelCall] = []


class CheckState(StrEnum):
    RUNNING = "running"
    PASSED = "passed"
    FAILED = "failed"
    # ended early, for a cause that says nothing of the system
    NO_VERDICT = "no_verdict"


class CheckStopped(StrEnum):
    """Why a check ended without a verdict."""

    PROVIDER = "provider"
    CREDITS = "credits"
    NO_MODELS = "no_models"
    # no sandbox was free, or one was lost
    SANDBOX = "sandbox"
    # the server stopped
    SERVER = "server"
    CANCELLED = "cancelled"
    EDITED = "edited"


class CaseFailure(StrEnum):
    """Why a case has no answer to score."""

    REQUEST = "request"
    # the system's answer is not connected, or comes from an idle worker
    NO_ANSWER = "no_answer"
    # too long to be kept whole
    TOO_LONG = "too_long"


class QuoteMiss(StrEnum):
    """Why a quote was wrong, by the first of these that holds."""

    TOO_LONG = "too_long"
    # it is no part of the input quoted
    NOT_EXACT = "not_exact"
    NO_FACT = "no_fact"


class LabCheckCase(BaseModel):
    """One case's result. `expected` is as it was, since the cases can change,
    and `missed` names the check's requirements by their place."""

    model_config = ConfigDict(frozen=True)

    request_id: str
    expected: Any
    missed: list[int]
    # why each wrong quote was wrong, by its field
    quotes: dict[str, QuoteMiss] = {}
    failure: CaseFailure | None = None
    called_large: bool


class LabCheck(BaseModel):
    """One check of a system against its challenge: `api/lab-checks.md`.
    `started` and `ended` are simulated time."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    lab_id: str
    # minted by the page, so a repeated start is recorded once
    client_id: str
    revision_id: str
    state: CheckState
    stopped: CheckStopped | None = None
    started: float
    ended: float | None = None
    # as they were when it started
    requirements: list[str]
    # the requirement on the large model by its place, and the most cases that
    # may call it. None without one
    large_model_at: int | None = None
    large_model_cases: int | None = None
    cases: list[LabCheckCase]


__all__ = [
    "CallState",
    "CaseFailure",
    "CheckState",
    "CheckStopped",
    "EditedWorker",
    "InputKind",
    "Lab",
    "LabChallenge",
    "LabCheck",
    "LabCheckCase",
    "LabConnection",
    "LabConnections",
    "LabDelivery",
    "LabInput",
    "LabModelCall",
    "LabOperation",
    "LabPart",
    "LabRequest",
    "LabRevision",
    "LabValue",
    "LabWorker",
    "LabWorkerRevision",
    "OperationState",
    "PartKind",
    "QuoteMiss",
    "RequestState",
    "Tier",
    "WorkerInput",
]

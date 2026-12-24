from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict


class LabWorker(BaseModel):
    model_config = ConfigDict(frozen=True)

    name: str
    code: str


class LabConnection(BaseModel):
    """`source` is a system input, or a worker whose output is passed."""

    model_config = ConfigDict(frozen=True)

    source: str
    worker: str
    input: str


class InputKind(StrEnum):
    """How an input's text is read."""

    TEXT = "text"
    JSON = "json"


class EditedWorker(LabWorker):
    # counted up by each saved edit
    version: int


class LabInput(BaseModel):
    """`text` is as typed, so it may not be readable as its kind yet."""

    model_config = ConfigDict(frozen=True)

    name: str
    text: str
    kind: InputKind
    version: int


class Lab(BaseModel):
    """One lab of a user, as it is now."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    user_id: str
    output: str
    workers: list[EditedWorker]
    inputs: list[LabInput]
    connections: list[LabConnection]


class LabRevision(BaseModel):
    """One fixed version of a learner's system. `revision` is its hash."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    lab_id: str
    revision: str
    inputs: list[str]
    output: str
    workers: list[LabWorker]
    connections: list[LabConnection]


class LabOperation(BaseModel):
    """`cut_from` is the output's full size in bytes, where a part is kept."""

    model_config = ConfigDict(frozen=True)

    revision_id: str
    worker: str
    output: Any | None = None
    cut_from: int | None = None
    error: str | None = None
    simulated_seconds: float | None = None


class LabRequest(BaseModel):
    """One request a lab answered: `api/lab.md`, The recorded requests."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    lab_id: str
    # minted by the page, so a repeated send is recorded once
    client_id: str
    revision_id: str
    inputs: dict[str, Any]
    operations: list[LabOperation]


__all__ = [
    "EditedWorker",
    "InputKind",
    "Lab",
    "LabConnection",
    "LabInput",
    "LabOperation",
    "LabRequest",
    "LabRevision",
    "LabWorker",
]

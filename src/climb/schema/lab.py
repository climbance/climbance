from datetime import datetime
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


class LabRevision(BaseModel):
    """One fixed version of a learner's system. `revision` is its hash."""

    model_config = ConfigDict(frozen=True)

    id: str
    created_at: datetime
    user_id: str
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
    user_id: str
    # minted by the page, so a repeated send is recorded once
    client_id: str
    revision_id: str
    inputs: dict[str, Any]
    operations: list[LabOperation]


__all__ = ["LabConnection", "LabOperation", "LabRequest", "LabRevision", "LabWorker"]

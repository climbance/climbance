"""What a lab starts from: `docs/architecture/api/lab.md`, Scenarios."""

from collections.abc import Mapping
from datetime import datetime
from enum import StrEnum
from typing import Self

from pydantic import BaseModel, ConfigDict, JsonValue, model_validator

from climb.lab.system import System
from climb.schema.lab import Lab, WorkerInput


class ScenarioType(StrEnum):
    CHALLENGE = "challenge"
    OPEN_LAB = "open_lab"


class ScenarioShown(BaseModel):
    """What a page reads of a scenario."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str
    type: ScenarioType
    title: str
    description: str
    # one sentence, on a challenge alone
    goal: str | None = None
    # what the goal takes, a condition each; none in an open lab
    requirements: list[str] = []
    # whether a lab of it can be checked
    has_cases: bool = False

    @model_validator(mode="after")
    def _a_goal_on_a_challenge_alone(self) -> Self:
        if self.type is ScenarioType.CHALLENGE and not (self.goal and self.goal.strip()):
            raise ValueError("a challenge needs a goal")
        if self.type is ScenarioType.OPEN_LAB and (self.goal is not None or self.requirements):
            raise ValueError("an open lab has no goal and no requirements")
        return self


class OfferedScenario(ScenarioShown):
    # offered to the author alone
    draft: bool


class Scenario(ScenarioShown):
    """`inputs` holds the sample of each system input, and `worker_inputs` the
    parameters of each worker's code."""

    system: System
    inputs: dict[str, JsonValue]
    worker_inputs: dict[str, list[WorkerInput]]

    @model_validator(mode="after")
    def _a_sample_per_input(self) -> Self:
        if set(self.inputs) != set(self.system.inputs):
            raise ValueError("a sample for each of the system's inputs, and no other")
        if set(self.worker_inputs) != set(self.system.workers):
            raise ValueError("the inputs of each of the system's workers, and no other")
        return self

    @property
    def shown(self) -> ScenarioShown:
        return ScenarioShown(**{name: getattr(self, name) for name in ScenarioShown.model_fields})


type Scenarios = Mapping[str, ScenarioShown]


class ListedLab(BaseModel):
    """`scenario` is none once the engine holds it no more."""

    id: str
    created_at: datetime
    # when its latest request was sent, or when it was created
    used_at: datetime
    # a check of it passed
    finished: bool
    scenario: ScenarioShown | None


class OpenedLab(Lab):
    # read from the scenario as it is now, so a corrected goal shows
    about: ScenarioShown | None

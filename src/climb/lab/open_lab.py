"""The open lab's scenario: `docs/architecture/api/lab.md`, The open lab."""

from climb.lab.scenario import Scenario, ScenarioType
from climb.lab.system import Connection, System
from climb.schema.lab import OPEN_LAB_ID, WorkerInput

SPLITTER = '''\
def split(report: str) -> list[str]:
    """Split a report into passages, one per paragraph."""
    return [part.strip() for part in report.split("\\n\\n") if part.strip()]
'''

RANKER = '''\
import re


def rank(passages: list[str], question: str) -> str:
    """Return the passage that shares the most words with the question."""
    asked = _words(question)
    return max(passages, key=lambda passage: len(asked & _words(passage)))


def _words(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", text.lower()))
'''

REPORT = """\
# Pump station north

The station moved to a new control unit in March.

The maximum pressure is 6 bar.

# Pump station south

The station still runs on the old control unit.

The maximum pressure is 4 bar.

# Pump station east

The station was repainted in May and has a new fence.

The maximum pressure is 9 bar.

# Pump station west

The station is inspected twice a year.

The maximum pressure is 5 bar."""


OPEN_LAB = Scenario(
    id=OPEN_LAB_ID,
    type=ScenarioType.OPEN_LAB,
    title="Open lab",
    description="Build and test your own systems. There is no goal to reach.",
    system=System(
        inputs=["report", "question"],
        workers={"splitter": SPLITTER, "ranker": RANKER},
        connections=[
            Connection(source="report", worker="splitter", input="report"),
            Connection(source="splitter", worker="ranker", input="passages"),
            Connection(source="question", worker="ranker", input="question"),
        ],
        output="ranker",
    ),
    inputs={
        "report": REPORT,
        "question": "What is the maximum pressure at pump station south?",
    },
    worker_inputs={
        "splitter": [WorkerInput(name="report")],
        "ranker": [WorkerInput(name="passages"), WorkerInput(name="question")],
    },
)

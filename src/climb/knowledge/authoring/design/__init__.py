"""The discrete-event witness core a trade-off claim's `design_witness` runs:
docs/architecture/concepts/design-witness.md."""

from climb.knowledge.authoring.design.decide import Bound, decide
from climb.knowledge.authoring.design.faults import down, partition, spike
from climb.knowledge.authoring.design.kernel import Exponential, Fixed, Lognormal, Zipf
from climb.knowledge.authoring.design.measure import Client
from climb.knowledge.authoring.design.model_server import ModelServer
from climb.knowledge.authoring.design.parts import (
    Balancer,
    Breaker,
    Broker,
    Cache,
    Database,
    Edge,
    Replicated,
    Server,
)

__all__ = [
    "Balancer",
    "Bound",
    "Breaker",
    "Broker",
    "Cache",
    "Client",
    "Database",
    "Edge",
    "Exponential",
    "Fixed",
    "Lognormal",
    "ModelServer",
    "Replicated",
    "Server",
    "Zipf",
    "decide",
    "down",
    "partition",
    "spike",
]

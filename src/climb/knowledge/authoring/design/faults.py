"""Faults as events, each from `at` to `until` seconds after the warm-up:
docs/architecture/concepts/design-witness.md."""

from climb.knowledge.authoring.design.kernel import Sim
from climb.knowledge.authoring.design.model_server import ModelServer
from climb.knowledge.authoring.design.parts import Edge, Server


def down(sim: Sim, part: Server | ModelServer, at: float, until: float) -> None:
    """The part fails every job it holds, and every call until it recovers."""
    sim.fault(at, until, part.fail, part.recover)


def spike(
    sim: Sim, part: Server | ModelServer | Edge, at: float, until: float, factor: float
) -> None:
    """A server's service time, or an edge's latency, multiplied by `factor`."""
    if isinstance(part, Edge):

        def start() -> None:
            part.extra = part.latency * (factor - 1)

        def end() -> None:
            part.extra = 0.0
    else:

        def start() -> None:
            part.slow = factor

        def end() -> None:
            part.slow = 1.0

    sim.fault(at, until, start, end)


def partition(sim: Sim, edge: Edge, at: float, until: float) -> None:
    """The edge drops every call: each waits for its timeout, or for ever."""

    def cut() -> None:
        edge.cut = True

    def heal() -> None:
        edge.cut = False

    sim.fault(at, until, cut, heal)

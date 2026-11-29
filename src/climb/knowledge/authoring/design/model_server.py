"""The model server kind, for the AI-serving slice:
docs/architecture/concepts/design-witness.md."""

from collections import deque
from typing import cast

from climb.knowledge.authoring.design.kernel import ERROR, OK, Reply, Request, Sim, Tally

type Job = tuple[Request, Reply, float]


class ModelServer:
    """`replicas` replicas sharing one queue. A replica takes a batch of up to
    `batch` requests once `batch` wait, or once the oldest has waited
    `window` seconds. A batch of b takes b prefills of the uncached input at
    `prefill_tps`, then the output decoded at `decode_tps` per sequence."""

    kind = "ModelServer"

    def __init__(
        self,
        sim: Sim,
        input_tokens: float,
        output_tokens: float,
        prefill_tps: float,
        decode_tps: float,
        batch: int = 1,
        window: float = 0.0,
        replicas: int = 1,
        prefix_hit: float = 0.0,
        cost_per_token: float = 0.0,
        name: str = "model",
    ) -> None:
        for field, value in (
            ("batch", batch),
            ("replicas", replicas),
            ("prefill_tps", prefill_tps),
            ("decode_tps", decode_tps),
            ("output_tokens", output_tokens),
        ):
            if not value > 0:
                raise ValueError(f"{name} {field} must be above 0, got {value}")
        if not 0 <= prefix_hit <= 1 or window < 0 or input_tokens < 0:
            raise ValueError(f"{name}: prefix_hit in [0, 1], window and input not negative")
        self.sim, self.batch, self.window, self.replicas = sim, batch, window, replicas
        sim.parts.append(self)
        self.uncached = input_tokens * (1 - prefix_hit)
        self.output = output_tokens
        self.prefill_tps, self.decode_tps = prefill_tps, decode_tps
        self.cost = (self.uncached + output_tokens) * cost_per_token
        self.tally = Tally(sim, name, replicas)
        self.queue: deque[Job] = deque()
        self.slow = 1.0
        self.down = False
        self.batches: list[tuple[int, float]] = []
        self._timed: Job | None = None
        self._epoch = 0

    def batch_time(self, b: int) -> float:
        return b * self.uncached / self.prefill_tps + self.output / self.decode_tps

    def call(self, req: Request, reply: Reply) -> None:
        if self.down:
            reply(ERROR)
            return
        job = (req, reply, self.sim.now)
        self.tally.enter(job)
        self.queue.append(job)
        self._launch()

    def _launch(self) -> None:
        while self.queue and self.tally.busy < self.replicas:
            head = self.queue[0]
            if len(self.queue) < self.batch and self.sim.now < head[2] + self.window:
                if self._timed is not head:
                    self._timed = head
                    self.sim.at(head[2] + self.window, self._launch)
                return
            taken = [self.queue.popleft() for _ in range(min(self.batch, len(self.queue)))]
            self._run(taken)

    def _run(self, taken: list[Job]) -> None:
        self.tally.working(1)
        took = self.batch_time(len(taken)) * self.slow
        epoch = self._epoch
        self.sim.after(took, lambda: self._finish(taken, took, epoch))

    def _finish(self, taken: list[Job], took: float, epoch: int) -> None:
        if epoch != self._epoch:
            return
        self.tally.working(-1)
        if self.sim.measuring:
            self.batches.append((len(taken), took))
        for job in taken:
            self.tally.leave(job)
        self._launch()
        for req, reply, _ in taken:
            req.cost += self.cost
            reply(OK)

    def fail(self) -> None:
        self.down = True
        self._epoch += 1
        held = cast("list[Job]", self.tally.held())
        self.queue.clear()
        self.tally.working(-self.tally.busy)
        for job in held:
            self.tally.leave(job)
        for job in held:
            job[1](ERROR)

    def recover(self) -> None:
        self.down = False
        self._launch()

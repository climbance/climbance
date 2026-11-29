"""The acceptance rule a trade-off key passes, applied by the core:
docs/authoring/concepts.md, `## Claims about a design`."""

import math
import multiprocessing
import statistics
from dataclasses import dataclass
from multiprocessing.pool import Pool

from climb.knowledge.authoring.design.measure import Builder, Run, measure

SEEDS = 20
# Student's t at 97.5% with SEEDS - 1 degrees of freedom
T95 = 2.093
MOVES = (0.8, 1.2)
SHOWN = ("p50", "p99", "p99.9", "throughput", "errors", "timeouts", "stale", "hit", "cost")


@dataclass(frozen=True)
class Bound:
    """The constraint: one metric under or over a bound."""

    metric: str
    under: float | None = None
    over: float | None = None

    def __post_init__(self) -> None:
        if (self.under is None) == (self.over is None):
            raise ValueError("a bound is under or over, not both")

    def __str__(self) -> str:
        return (
            f"{self.metric} < {self.under:.3g}"
            if self.under is not None
            else (f"{self.metric} > {self.over:.3g}")
        )


def interval(values: list[float]) -> tuple[float, float]:
    """The mean over seeds and the half-width of its 95% confidence interval."""
    if any(math.isinf(v) for v in values):
        return math.inf, 0.0
    return statistics.fmean(values), T95 * statistics.stdev(values) / math.sqrt(len(values))


def verdict(mean: float, half: float, bound: Bound) -> str:
    low, high = mean - half, mean + half
    if bound.under is not None:
        return "meets" if high < bound.under else "fails" if low > bound.under else "undecided"
    assert bound.over is not None
    return "meets" if low > bound.over else "fails" if high < bound.over else "undecided"


@dataclass
class Judged:
    runs: list[Run]
    mean: float
    half: float
    verdict: str


# the designs a forked worker inherits, so a builder need not pickle
_designs: dict[str, Builder] = {}


def _one(name: str, premises: dict[str, float], seed: int) -> Run:
    return measure(_designs[name], premises, seed)


def judge(pool: Pool | None, premises: dict[str, float], bound: Bound) -> dict[str, Judged]:
    jobs = [(name, premises, seed) for name in _designs for seed in range(SEEDS)]
    runs = pool.starmap(_one, jobs) if pool else [_one(*job) for job in jobs]
    found: dict[str, Judged] = {}
    for i, name in enumerate(_designs):
        mine = runs[i * SEEDS : (i + 1) * SEEDS]
        mean, half = interval([run.metrics[bound.metric] for run in mine])
        found[name] = Judged(mine, mean, half, verdict(mean, half, bound))
    return found


def holder(judged: dict[str, Judged]) -> str | None:
    """The one design meeting the constraint while every other fails it."""
    meets = [name for name, one in judged.items() if one.verdict == "meets"]
    fails = [name for name, one in judged.items() if one.verdict == "fails"]
    return meets[0] if len(meets) == 1 and len(fails) == len(judged) - 1 else None


def _moved(value: float, factor: float) -> float:
    # a count stays a count
    return round(value * factor) if isinstance(value, int) else value * factor


def _lines(name: str, one: Judged, bound: Bound) -> list[str]:
    means = {
        metric: statistics.fmean(run.metrics[metric] for run in one.runs)
        for metric in SHOWN
        if metric in one.runs[0].metrics
    }
    busiest = {
        part: statistics.fmean(run.utilisation[part] for run in one.runs)
        for part in one.runs[0].utilisation
    }
    shown = [f"{metric} {value:.3g}" for metric, value in means.items()]
    if busiest:
        part = max(busiest, key=busiest.__getitem__)
        shown.append(f"busiest {part} {busiest[part]:.3g}")
    deepest = {
        part: statistics.fmean(run.peaks[part] for run in one.runs) for part in one.runs[0].peaks
    }
    if deepest:
        part = max(deepest, key=deepest.__getitem__)
        shown.append(f"deepest {part} {deepest[part]:.3g}")
    return [
        f"{name}: {one.verdict} {bound}, {one.mean:.3g} ± {one.half:.3g}",
        *("  " + "  ".join(shown[i : i + 4]) for i in range(0, len(shown), 4)),
    ]


def decide(
    designs: dict[str, Builder],
    premises: dict[str, float],
    bound: Bound,
    parallel: bool = True,
) -> str:
    """Each design's metrics and verdict, then each premise moved, then
    `holds: <design>` or `refused: <reason>` as the last line. `parallel`
    forks a worker per core, which a threaded caller turns off."""
    _designs.clear()
    _designs.update(designs)
    if not parallel:
        return _decided(None, premises, bound)
    # fork, not spawn: each worker inherits the builders the witness defined
    with multiprocessing.get_context("fork").Pool() as pool:
        return _decided(pool, premises, bound)


def _decided(pool: Pool | None, premises: dict[str, float], bound: Bound) -> str:
    judged = judge(pool, premises, bound)
    lines = [line for name, one in judged.items() for line in _lines(name, one, bound)]
    key = holder(judged)
    if key is None:
        undecided = [name for name, one in judged.items() if one.verdict == "undecided"]
        why = f"{', '.join(undecided)} undecided" if undecided else "no one design meets it"
        return "\n".join([*lines, f"refused: {why}"])
    for premise, value in premises.items():
        for factor in MOVES:
            moved = premises | {premise: _moved(value, factor)}
            at = f"{premise} at {factor:.0%}"
            try:
                now = holder(judge(pool, moved, bound))
            except ValueError as error:
                return "\n".join([*lines, f"refused: {at}: {error}"])
            if now != key:
                return "\n".join([*lines, f"refused: {at} gives {now or 'no key'}"])
    lines.append(f"each premise at 80% and 120%: {key}")
    return "\n".join([*lines, f"holds: {key}"])

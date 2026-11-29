"""The landing gate: `cli/ai-task-generation/landing-gate.md`."""

import math
from dataclasses import dataclass

Z = 1.96  # 95%


def half_width(p: float, n: int) -> float:
    """The Wilson interval's half-width for a proportion near `p` over `n`."""
    spread = Z * math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n))
    return spread / (1 + Z * Z / n)


def rounded_down(value: float) -> float:
    # the nudge: 0.55 computed as 0.5499999 still reads as 0.55
    return max(0.0, math.floor(value * 100 + 1e-9) / 100)


@dataclass(frozen=True)
class Thresholds:
    bar: float
    floors: dict[str, float]
    separating: tuple[str, ...]  # the slices whose floor the baseline fails by a margin


def thresholds(
    reference: tuple[float, dict[str, float]],
    baseline: tuple[float, dict[str, float]],
    counts: dict[str, int],
) -> Thresholds | None:
    """The bar and the floors between the two hidden gradings, or None where
    the lead is under two half-widths overall or on every slice."""
    total = sum(counts.values())
    (ref, ref_slices), (base, base_slices) = reference, baseline
    bar = (ref + base) / 2
    if ref - base < 2 * half_width(bar, total):
        return None
    floors: dict[str, float] = {}
    separating: list[str] = []
    for name, n in sorted(counts.items()):
        high, low = ref_slices[name], base_slices[name]
        middle = (high + low) / 2
        if high - low >= 2 * half_width(middle, n):
            floors[name] = rounded_down(middle)
            separating.append(name)
        else:
            lower = min(high, low)
            floors[name] = rounded_down(lower - half_width(lower, n))
    if not separating:
        return None
    return Thresholds(rounded_down(bar), floors, tuple(separating))

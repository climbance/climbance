"""A user's projected contest rating, from each technique's chance to solve
over a representative contest: `api/projection.md`."""

import json
import math
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from functools import cache
from importlib import resources

from pydantic import BaseModel, ConfigDict

from climb.glicko import Rated
from climb.measured import technique_abilities
from climb.storage import Database

LOW, HIGH = -1000.0, 6000.0
MOST_STEPS = 100
TOLERANCE = 1e-9
# d/dr of 10 ** (-r / 400), over the power it multiplies
SLOPE = math.log(10) / 400


class ContestProblem(BaseModel):
    """Problems of one rating meeting the same needs. A need is met by any one
    of its techniques."""

    model_config = ConfigDict(frozen=True)

    rating: float
    needs: tuple[tuple[str, ...], ...]
    count: int


class Projected(BaseModel):
    model_config = ConfigDict(frozen=True)

    rating: float
    deviation: float
    # the contest's techniques a sitting reached
    techniques: int


@cache
def contest() -> tuple[ContestProblem, ...]:
    raw = json.loads(resources.files("climb").joinpath("contest.json").read_text())
    return tuple(ContestProblem.model_validate(one) for one in raw["problems"])


@cache
def _contest_shape() -> _Shape:
    return _Shape.of(contest())


def projected(root: Database, user_id: str, at: datetime | None = None) -> Projected:
    held, start = technique_abilities(root, user_id, at)
    return project({key: rated for key, (rated, _) in held.items()}, start, contest())


def project(
    held: Mapping[str, Rated], start: Rated, problems: Sequence[ContestProblem]
) -> Projected:
    """The rating at the mean abilities, and its deviation: each uncertain
    ability's move of the rating over one deviation, in quadrature."""
    shape = _contest_shape() if problems is contest() else _Shape.of(problems)
    reached = held.keys() & set(shape.names)
    if not reached:
        # every need reads the start, so the projection moves with it alone
        return Projected(rating=start.rating, deviation=start.deviation, techniques=0)
    mean = _held(held, start.rating, shape.names)
    strengths = shape.strengths(mean, start.rating)
    solves = shape.solves(strengths)
    rating = shape.rating_for(sum(solves))

    def moved(t: str, sign: int) -> float:
        ability = mean | {t: held[t].rating + sign * held[t].deviation}
        return shape.rating_for(shape.moved(strengths, solves, ability, start.rating, t))

    moves = [moved(t, 1) - moved(t, -1) for t in sorted(reached)]
    # every technique no sitting reached is the start, so moves with it
    up, down = start.rating + start.deviation, start.rating - start.deviation
    moves.append(
        shape.performance(_held(held, up, shape.names), up)
        - shape.performance(_held(held, down, shape.names), down)
    )
    deviation = math.sqrt(sum((one / 2) ** 2 for one in moves))
    return Projected(rating=rating, deviation=deviation, techniques=len(reached))


def _held(held: Mapping[str, Rated], start: float, names: Sequence[str]) -> dict[str, float]:
    found = {t: start for t in names}
    for t, one in held.items():
        found[t] = one.rating
    return found


@dataclass(frozen=True, slots=True)
class _Shape:
    """The contest grouped once per projection: its distinct need sets, and
    each rating's power, the logistic read as 1 / (1 + power(r) / power(a))."""

    names: tuple[str, ...]
    needs: tuple[tuple[tuple[str, ...], ...], ...]
    # per need set, each of its problems' count and rating's power
    terms: tuple[tuple[tuple[int, float], ...], ...]
    # per technique, the need sets naming it: a move of its ability changes
    # those sets' solves alone
    holding: Mapping[str, tuple[int, ...]]
    ratings: tuple[tuple[float, int], ...]  # each rating's power, and its problems

    @classmethod
    def of(cls, problems: Sequence[ContestProblem]) -> _Shape:
        needs = tuple(dict.fromkeys(one.needs for one in problems))
        index = {one: n for n, one in enumerate(needs)}
        terms: list[list[tuple[int, float]]] = [[] for _ in needs]
        counted = Counter[float]()
        for one in problems:
            terms[index[one.needs]].append((one.count, _power(one.rating)))
            counted[one.rating] += one.count
        holding: dict[str, list[int]] = {}
        for k, need in enumerate(needs):
            for t in {t for one in need for t in one}:
                holding.setdefault(t, []).append(k)
        return cls(
            names=tuple(sorted(holding)),
            needs=needs,
            terms=tuple(tuple(one) for one in terms),
            holding={t: tuple(ks) for t, ks in holding.items()},
            ratings=tuple((_power(r), count) for r, count in counted.items()),
        )

    def strengths(self, ability: Mapping[str, float], start: float) -> list[float]:
        # a set's ability is its weakest need's, and a need's its strongest
        # technique's; a set of no need reads the start
        return [self._strength(k, ability, start) for k in range(len(self.needs))]

    def solves(self, strengths: Sequence[float]) -> list[float]:
        """The expected solves of each need set's problems."""
        return [self._solved(k, one) for k, one in enumerate(strengths)]

    def moved(
        self,
        strengths: Sequence[float],
        solves: Sequence[float],
        ability: Mapping[str, float],
        start: float,
        t: str,
    ) -> float:
        """The expected solves once `t`'s ability reads as `ability` gives,
        every other technique's as `strengths` and `solves` were read. A set
        whose ability `t` does not bind keeps its solves."""
        total = sum(solves)
        for k in self.holding.get(t, ()):
            strength = self._strength(k, ability, start)
            if strength != strengths[k]:
                total += self._solved(k, strength) - solves[k]
        return total

    def _strength(self, k: int, ability: Mapping[str, float], start: float) -> float:
        need = self.needs[k]
        return min(max(ability[t] for t in one) for one in need) if need else start

    def _solved(self, k: int, strength: float) -> float:
        weakest = 1 / _power(strength)
        return sum(count / (1 + power * weakest) for count, power in self.terms[k])

    def performance(self, ability: Mapping[str, float], start: float) -> float:
        return self.rating_for(sum(self.solves(self.strengths(ability, start))))

    def rating_for(self, solves: float) -> float:
        """The rating whose expected solves on the contest equal `solves`."""
        # Newton's method on the rating, kept inside a bracket of the root so a
        # step past it halves the bracket instead
        low, high = LOW, HIGH
        rating = (low + high) / 2
        for _ in range(MOST_STEPS):
            at = 1 / _power(rating)
            expected, slope = 0.0, 0.0
            for power, count in self.ratings:
                term = 1 + power * at
                expected += count / term
                slope += count * power * at / (term * term)
            if expected < solves:
                low = rating
            else:
                high = rating
            step = rating - (expected - solves) / (slope * SLOPE) if slope else rating
            following = step if low < step < high else (low + high) / 2
            if abs(following - rating) < TOLERANCE:
                return following
            rating = following
        return rating


def _power(rating: float) -> float:
    return 10 ** (rating / 400)

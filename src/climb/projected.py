"""A user's projected contest rating, from each technique's chance to solve
over a representative contest: `api/projection.md`."""

import json
import random
import statistics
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

DRAWS = 400
# fixed, so one log reads one deviation on every read
SEED = 0
LOW, HIGH = -1000.0, 6000.0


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


def projected(root: Database, user_id: str, at: datetime | None = None) -> Projected:
    held, start = technique_abilities(root, user_id, at)
    return project({key: rated for key, (rated, _) in held.items()}, start, contest())


def project(
    held: Mapping[str, Rated], start: Rated, problems: Sequence[ContestProblem]
) -> Projected:
    """The rating at the mean abilities, and its spread over draws of them."""
    shape = _Shape.of(problems)
    if not held.keys() & set(shape.names):
        return _unreached(held, start)
    rating = shape.performance(_held(held, start.rating, shape.names, None), start.rating)
    draw = random.Random(SEED)
    spread: list[float] = []
    for _ in range(DRAWS):
        # every technique no sitting reached is the start, so shares its draw
        begun = draw.gauss(start.rating, start.deviation)
        spread.append(shape.performance(_held(held, begun, shape.names, draw), begun))
    reached = len(held.keys() & set(shape.names))
    return Projected(rating=rating, deviation=statistics.pstdev(spread), techniques=reached)


def _unreached(held: Mapping[str, Rated], start: Rated) -> Projected:
    """Every need reads the start, so each draw projects the start it drew."""
    draw = random.Random(SEED)
    spread: list[float] = []
    for _ in range(DRAWS):
        spread.append(draw.gauss(start.rating, start.deviation))
        # drawn as `project` draws them, so the seeded sequence stays the same
        for one in held.values():
            draw.gauss(one.rating, one.deviation)
    return Projected(rating=start.rating, deviation=statistics.pstdev(spread), techniques=0)


def _held(
    held: Mapping[str, Rated], start: float, names: Sequence[str], draw: random.Random | None
) -> dict[str, float]:
    found = {t: start for t in names}
    for t, one in held.items():
        found[t] = draw.gauss(one.rating, one.deviation) if draw else one.rating
    return found


@dataclass(frozen=True, slots=True)
class _Shape:
    """The contest grouped once per projection: its distinct need sets, and
    each rating's power, the logistic read as 1 / (1 + power(r) / power(a))."""

    names: tuple[str, ...]
    needs: tuple[tuple[tuple[str, ...], ...], ...]
    # per problem: its need set's index, its count and its rating's power
    terms: tuple[tuple[int, int, float], ...]
    ratings: tuple[tuple[float, int], ...]  # each rating's power, and its problems

    @classmethod
    def of(cls, problems: Sequence[ContestProblem]) -> _Shape:
        needs = tuple(dict.fromkeys(one.needs for one in problems))
        index = {one: n for n, one in enumerate(needs)}
        counted = Counter[float]()
        for one in problems:
            counted[one.rating] += one.count
        return cls(
            names=tuple(sorted({t for need in needs for one in need for t in one})),
            needs=needs,
            terms=tuple((index[one.needs], one.count, _power(one.rating)) for one in problems),
            ratings=tuple((_power(r), count) for r, count in counted.items()),
        )

    def performance(self, ability: Mapping[str, float], start: float) -> float:
        """The rating whose expected solves on the contest equal the user's."""
        # a problem's ability is its weakest need's, and a need's its strongest
        # technique's; a problem with no need reads the start
        weakest = [
            1 / _power(min(max(ability[t] for t in need) for need in one) if one else start)
            for one in self.needs
        ]
        solves = sum(count / (1 + power * weakest[k]) for k, count, power in self.terms)
        low, high = LOW, HIGH
        for _ in range(40):
            mid = (low + high) / 2
            at = 1 / _power(mid)
            if sum(count / (1 + power * at) for power, count in self.ratings) < solves:
                low = mid
            else:
                high = mid
        return (low + high) / 2


def _power(rating: float) -> float:
    return 10 ** (rating / 400)

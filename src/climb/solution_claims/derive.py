"""What solving a problem can take. A view, never stored truth."""

from collections.abc import Collection, Iterable

from sqlalchemy import select

from climb.problems.store import HEAD, ProblemStore
from climb.problems.table import problems
from climb.problems.views import refreshed, served_problems
from climb.ratings import RatingLog, Scored, Standing, standing_ratings, with_standing_difficulty
from climb.schema import (
    ClaimHead,
    DifficultyRating,
    Problem,
    ProblemHead,
    Solution,
    SolutionClaim,
    SolutionHead,
    SolutionRole,
)
from climb.schema.rating import band
from climb.solution_claims.standing import standing_solution_claims
from climb.solution_claims.store import SolutionClaimLog
from climb.solutions.store import SolutionLog
from climb.storage import Database, among
from climb.techniques import lineage, with_ancestors


def derive(
    problems: Iterable[Problem | ProblemHead],
    solutions: Iterable[Solution | SolutionHead],
    claims: Iterable[SolutionClaim | ClaimHead],
) -> dict[str, list[str]]:
    """The techniques each problem's canonicals were read as, keyed by problem.

    The reference is excluded, for the reason `cli/generation/problem.md` gives.
    A canonical nothing has read contributes nothing, which is not a verdict
    that it used no technique. A claimed code brings every code it is a kind of.
    """
    standing = standing_solution_claims(claims)
    derived: dict[str, set[str]] = {problem.id: set() for problem in problems}
    for solution in solutions:
        if solution.role is not SolutionRole.CANONICAL or solution.problem_id not in derived:
            continue
        claim = standing.get(solution.id)
        if claim is not None:
            derived[solution.problem_id] |= with_ancestors(claim.techniques)
    # sorted: a claim's prompt is rendered from these, and the prompt hash is
    # taken over that text.
    return {problem_id: sorted(codes) for problem_id, codes in derived.items()}


def with_techniques[P: (Problem, ProblemHead)](
    problems: Iterable[P],
    solutions: Iterable[Solution | SolutionHead],
    claims: Iterable[SolutionClaim | ClaimHead],
) -> list[P]:
    """Each problem carrying the view rather than what its record stores."""
    problems = list(problems)
    derived = derive(problems, solutions, claims)
    return [problem.model_copy(update={"techniques": derived[problem.id]}) for problem in problems]


def load_problem(root: Database, problem_id: str) -> Problem | None:
    """One stored problem carrying the view, read without the rest of the
    corpus. `None` where the store holds no such problem."""
    problem = ProblemStore(root).get(problem_id)
    if problem is None:
        return None
    solutions = SolutionLog(root).for_problem(problem_id)
    claims = [
        claim
        for solution in solutions
        for claim in SolutionClaimLog(root).for_solution(solution.id)
    ]
    rated = with_standing_difficulty([problem], RatingLog(root).for_problem(problem_id))
    return with_techniques(rated, solutions, claims)[0]


def named_problems(root: Database, ids: Collection[str]) -> list[Problem]:
    """The stored problems named, each with its techniques and its standing
    difficulty, read without the rest of the corpus."""
    if not ids:
        return []
    canonicals = SolutionLog(root).heads(SolutionRole.CANONICAL, problem_ids=ids)
    claims = SolutionClaimLog(root).heads([one.id for one in canonicals])
    rated = with_standing_difficulty(
        ProblemStore(root).named(ids), RatingLog(root).for_problems(ids)
    )
    return with_techniques(rated, canonicals, claims)


def named_heads(
    root: Database, ids: Collection[str]
) -> tuple[list[ProblemHead], dict[str, Scored]]:
    """The stored problems named, each with its techniques, read without
    their statement and provenance, and each one's standing score where it
    has one. A served problem's come from `served_problems` in the same
    query, and only a retired one's are read from its canonicals and
    ratings, since the view holds no row for it."""
    if not ids:
        return [], {}
    refreshed(root)
    columns = [problems.c[name] for name in HEAD]
    query = (
        select(
            *columns,
            served_problems.c.codes,
            served_problems.c.score,
            served_problems.c.deviation,
        )
        .outerjoin(served_problems, served_problems.c.id == problems.c.id)
        .where(among(problems.c.id, ids))
    )
    with root.connect() as conn:
        rows = conn.execute(query).mappings().all()
    # the standing difficulty, as `named_problems` and a ladder's rows label it
    heads = [
        ProblemHead.model_validate(
            {name: row[name] for name in HEAD}
            | {"techniques": list(lineage(tuple(row["codes"] or ())))}
            | ({"difficulty": band(row["score"])} if row["score"] is not None else {})
        )
        for row in rows
    ]
    scores: dict[str, Scored] = {
        row["id"]: Standing(score=row["score"], deviation=row["deviation"])
        for row in rows
        if row["score"] is not None
    }
    retired = [one for one, row in zip(heads, rows, strict=True) if row["codes"] is None]
    if not retired:
        return heads, scores
    named = [one.id for one in retired]
    canonicals = SolutionLog(root).heads(SolutionRole.CANONICAL, problem_ids=named)
    claims = SolutionClaimLog(root).heads([one.id for one in canonicals])
    derived = {one.id: one for one in with_techniques(retired, canonicals, claims)}
    scores |= standing_ratings(RatingLog(root).for_problems(named))
    retired_ids = set(named)
    heads = [derived.get(one.id, one) for one in heads]
    return [
        one.model_copy(update={"difficulty": band(scores[one.id].score)})
        if one.id in retired_ids and one.id in scores
        else one
        for one in heads
    ], scores


def load_problems(
    root: Database, solutions: Iterable[Solution | SolutionHead] | None = None
) -> list[Problem]:
    """Every stored problem with its techniques and its standing difficulty."""
    return viewed(root, ProblemStore(root).all(), RatingLog(root).ratings(), solutions)


def viewed(
    root: Database,
    stored: Iterable[Problem],
    ratings: Iterable[DifficultyRating],
    solutions: Iterable[Solution | SolutionHead] | None = None,
) -> list[Problem]:
    """Stored problems carrying the view, for a reader that holds the records
    and the ratings for other figures too. `solutions`, where the reader holds
    the heads already, spares a second read of them."""
    rated = with_standing_difficulty(stored, ratings)
    if solutions is None:
        solutions = SolutionLog(root).heads(SolutionRole.CANONICAL)
    return with_techniques(rated, solutions, SolutionClaimLog(root).heads())

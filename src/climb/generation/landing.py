"""Storing a problem the runs kept: its cases, its solutions, the verification
runs of the canonical and the reference, and the match, in one transaction."""

from collections.abc import Callable
from dataclasses import dataclass

from climb import mint
from climb.cases import CaseLog
from climb.generation.checks import CAP_MS
from climb.matches import MatchLog
from climb.problems import ProblemStore
from climb.runner import runner, verify
from climb.schema import (
    Draft,
    MachineProvenance,
    Problem,
    SettledCase,
    SolutionRole,
    Template,
)
from climb.solutions import SolutionLog
from climb.storage import Database
from climb.verifications import VerificationLog


@dataclass(frozen=True)
class Corpus:
    # held together because a problem lands in all four or in none of them
    problems: ProblemStore
    cases: CaseLog
    solutions: SolutionLog
    matches: MatchLog
    verifications: VerificationLog

    @classmethod
    def at(cls, root: Database) -> Corpus:
        return cls(
            ProblemStore(root),
            CaseLog(root),
            SolutionLog(root),
            MatchLog(root),
            VerificationLog(root),
        )


def copied(provenance: MachineProvenance | None) -> MachineProvenance:
    """The configuration a draft already holds. A step that answered copied it
    whole, so a missing one is a step the draft never took."""
    if provenance is None:
        raise ValueError("a landing draft carries the configuration of every step it took")
    return provenance


def landing(draft: Draft) -> list[SettledCase]:
    """The set the problem carries, in the order it was built: what the two
    solutions settled, what the fuzz pass kept, what the rounds won, then the
    separating case."""
    return [
        *draft.cases,
        *draft.kept,
        *draft.won,
        *([draft.separating_case] if draft.separating_case else []),
    ]


def land(
    corpus: Corpus,
    template: Template,
    draft: Draft,
    *,
    on_stored: Callable[[str], None] | None = None,
) -> Problem:
    provenance = copied(draft.generator_provenance)
    problem = mint.generated_problem(
        draft.title,
        draft.statement,
        target_template_id=template.id,
        difficulty=draft.difficulty,
        provenance=provenance,
    )
    # the case's own call rather than the problem's: a mutation round and the
    # speedup search propose arguments at their own configuration
    cases = [
        mint.case(
            problem.id,
            case.args,
            case.expected,
            expected_from=case.expected_from,
            round=case.round,
            repeats=case.repeats,
            provenance=case.provenance,
        )
        for case in landing(draft)
    ]
    canonical = mint.solution(
        problem.id, draft.canonical, SolutionRole.CANONICAL, provenance=provenance
    )
    if draft.reference is None:
        raise ValueError("a landing draft carries the reference its blind call wrote")
    reference = mint.solution(
        problem.id,
        draft.reference,
        SolutionRole.REFERENCE,
        provenance=copied(draft.blind_provenance),
    )
    solutions = [canonical, reference]
    if draft.naive is not None:
        # stored so a later search measures against the solution this run paid
        # for. Absent where the template claims no speedup, since nothing
        # measures a form that is its own optimum
        solutions.append(
            mint.solution(
                problem.id,
                draft.naive,
                SolutionRole.NAIVE,
                provenance=copied(draft.naive_provenance),
            )
        )
    # the run each of the two landed on, over the set as it landed, and before
    # the transaction so no run holds it open:
    # `cli/generation/verification-runs.md`
    runs = [
        mint.verification(
            one.id,
            cap_ms=CAP_MS,
            runner=runner(),
            results=verify(one.code, cases, cap_ms=CAP_MS),
        )
        for one in (canonical, reference)
    ]
    # one transaction: a reader finds the problem with every part of it or
    # finds nothing, and the problem goes first, since every other record
    # names it
    with corpus.problems.root.transaction():
        problem = corpus.problems.put(problem)
        for case in cases:
            corpus.cases.append(case)
        for solution in solutions:
            corpus.solutions.append(solution)
        for run in runs:
            corpus.verifications.append(run)
        corpus.matches.append(mint.generator_match(template.id, canonical.id))
        if on_stored is not None:
            on_stored(problem.id)
    return problem


__all__ = ["Corpus", "copied", "land", "landing"]

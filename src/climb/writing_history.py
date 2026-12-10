"""Trace a writing through holds and resumes to its landed problem."""

from sqlalchemy import func, select

from climb.outcomes import OutcomeLog
from climb.outcomes.table import site_outcomes
from climb.problems.table import problems
from climb.schema import CallSite, SiteOutcome

named_writings = select(site_outcomes.c.writing_id, site_outcomes.c.problem_id).where(
    site_outcomes.c.problem_id.is_not(None)
)
# A resume can land using only local steps. Use its generator call if the
# writing never named a problem and the call identifies exactly one.
generated = (
    select(problems.c.call_id, func.min(problems.c.id).label("problem_id"))
    .group_by(problems.c.call_id)
    .having(func.count() == 1)
    .subquery()
)
landed_writings = named_writings.union(
    select(site_outcomes.c.writing_id, generated.c.problem_id)
    .join(generated, generated.c.call_id == site_outcomes.c.call_id)
    .where(
        site_outcomes.c.site == CallSite.GENERATOR,
        site_outcomes.c.writing_id.not_in(
            named_writings.with_only_columns(site_outcomes.c.writing_id)
        ),
    )
).subquery()


def with_landed_problems(log: OutcomeLog) -> list[SiteOutcome]:
    """Resolve outcomes recorded before their problem landed."""
    with log.root.connect() as conn:
        landed = {writing: problem for writing, problem in conn.execute(select(landed_writings))}
    return [
        one.model_copy(update={"problem_id": landed[one.writing_id]})
        if one.problem_id is None and one.writing_id in landed
        else one
        for one in log.outcomes()
    ]


def problem_history(log: OutcomeLog, problem_id: str) -> list[SiteOutcome]:
    writings = select(landed_writings.c.writing_id).where(
        landed_writings.c.problem_id == problem_id
    )
    return log.where(site_outcomes.c.writing_id.in_(writings))

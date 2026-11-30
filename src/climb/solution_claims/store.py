from collections.abc import Collection

from sqlalchemy import select

from climb.schema import ClaimHead, SolutionClaim
from climb.solution_claims.table import solution_claims
from climb.storage import Database, Log, among


class SolutionClaimLog(Log[SolutionClaim]):
    """Solution claims, the user's and the machine's alike."""

    def __init__(self, root: Database) -> None:
        super().__init__(root, solution_claims, SolutionClaim)

    def claims(self) -> list[SolutionClaim]:
        return self.all()

    def heads(self, solution_ids: Collection[str] | None = None) -> list[ClaimHead]:
        """Every claim without its provenance, in the order appended, so a tie
        on `created_at` stands as it does over the whole records."""
        t = solution_claims
        query = select(t.c.created_at, t.c.solution_id, t.c.techniques, t.c.source)
        if solution_ids is not None:
            query = query.where(among(t.c.solution_id, solution_ids))
        with self.root.connect() as conn:
            return [
                ClaimHead(created_at=at, solution_id=solution, techniques=codes, source=source)
                for at, solution, codes, source in conn.execute(query.order_by(t.c.appended))
            ]

    def for_solution(self, solution_id: str) -> list[SolutionClaim]:
        return self.where(solution_claims.c.solution_id == solution_id)

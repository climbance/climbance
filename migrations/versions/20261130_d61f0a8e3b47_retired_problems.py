"""retired problems

Revision: d61f0a8e3b47
Revises: a7e3c91d5b20
"""

from collections.abc import Sequence

from alembic import op

revision: str = "d61f0a8e3b47"
down_revision: str | Sequence[str] | None = "a7e3c91d5b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# `served_problems`' fold over the retired problems, so a log naming one reads
# its head in the same query: `api/README.md`, Corpus reads
RETIRED_PROBLEMS = """
CREATE MATERIALIZED VIEW retired_problems AS
WITH claims AS (
    SELECT DISTINCT ON (solution_id) solution_id, techniques
    FROM solution_claims
    ORDER BY solution_id, source = 'user' DESC, created_at DESC, appended DESC
), rated AS (
    SELECT DISTINCT ON (problem_id) problem_id, score, deviation
    FROM difficulty_ratings
    ORDER BY problem_id, source = 'user' DESC, created_at DESC, appended DESC
), claimed AS (
    SELECT s.problem_id, array_agg(DISTINCT claimed_code.code ORDER BY claimed_code.code) AS codes
    FROM solutions s
    JOIN claims c ON c.solution_id = s.id
    CROSS JOIN unnest(c.techniques) AS claimed_code(code)
    WHERE s.role = 'canonical'
    GROUP BY s.problem_id
)
SELECT
    p.id,
    rated.score,
    rated.deviation,
    COALESCE(claimed.codes, '{}') AS codes
FROM problems p
LEFT JOIN rated ON rated.problem_id = p.id
LEFT JOIN claimed ON claimed.problem_id = p.id
WHERE p.status = 'retired'
"""


def upgrade() -> None:
    op.execute(RETIRED_PROBLEMS)
    op.execute("CREATE UNIQUE INDEX retired_problems_id_idx ON retired_problems (id)")


def downgrade() -> None:
    op.execute("DROP MATERIALIZED VIEW retired_problems")
    op.execute("DELETE FROM corpus_view_builds WHERE view = 'retired_problems'")

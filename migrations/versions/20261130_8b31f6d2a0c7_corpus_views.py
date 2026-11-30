"""corpus views

Revision: 8b31f6d2a0c7
Revises: 5e0c2a91d7b4
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "8b31f6d2a0c7"
down_revision: str | Sequence[str] | None = "5e0c2a91d7b4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Each fold is the one `standing` makes in Python: per writer, weakest first,
# the latest by `created_at`, a tie going to the later append
SERVED_PROBLEMS = """
CREATE MATERIALIZED VIEW served_problems AS
WITH claims AS (
    SELECT DISTINCT ON (solution_id) solution_id, techniques
    FROM solution_claims
    ORDER BY solution_id, source = 'user' DESC, created_at DESC, appended DESC
), rated AS (
    SELECT DISTINCT ON (problem_id) problem_id, score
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
    p.target_template_id,
    p.target_technique,
    p.difficulty,
    rated.score,
    COALESCE(claimed.codes, '{}') AS codes
FROM problems p
LEFT JOIN rated ON rated.problem_id = p.id
LEFT JOIN claimed ON claimed.problem_id = p.id
WHERE p.status <> 'retired'
"""

TEMPLATE_PROBLEMS = """
CREATE MATERIALIZED VIEW template_problems AS
WITH verdicts AS (
    SELECT DISTINCT ON (template_id, solution_id) template_id, solution_id, matched
    FROM template_matches
    ORDER BY
        template_id,
        solution_id,
        CASE source WHEN 'user' THEN 2 WHEN 'generator' THEN 1 ELSE 0 END DESC,
        created_at DESC,
        appended DESC
), placed AS (
    SELECT m.template_id, s.problem_id, min(m.created_at) AS matched_at
    FROM template_matches m
    JOIN solutions s ON s.id = m.solution_id
    WHERE m.matched
    GROUP BY m.template_id, s.problem_id
)
SELECT placed.template_id, placed.problem_id, placed.matched_at
FROM placed
JOIN problems p ON p.id = placed.problem_id AND p.status <> 'retired'
WHERE EXISTS (
    SELECT 1
    FROM verdicts v
    JOIN solutions s ON s.id = v.solution_id
    WHERE v.matched
        AND v.template_id = placed.template_id
        AND s.problem_id = placed.problem_id
        AND s.role = 'canonical'
)
"""


def upgrade() -> None:
    op.create_table(
        "corpus_view_builds",
        sa.Column("view", sa.Text(), nullable=False),
        sa.Column("version", sa.BigInteger(), nullable=False),
        sa.PrimaryKeyConstraint("view", name=op.f("corpus_view_builds_pkey")),
    )
    op.execute(SERVED_PROBLEMS)
    op.execute(TEMPLATE_PROBLEMS)
    # unique, as a concurrent refresh needs
    op.execute("CREATE UNIQUE INDEX served_problems_id_idx ON served_problems (id)")
    op.execute("CREATE INDEX served_problems_codes_idx ON served_problems USING gin (codes)")
    op.execute(
        "CREATE UNIQUE INDEX template_problems_template_id_problem_id_idx"
        " ON template_problems (template_id, problem_id)"
    )


def downgrade() -> None:
    op.execute("DROP MATERIALIZED VIEW template_problems")
    op.execute("DROP MATERIALIZED VIEW served_problems")
    op.drop_table("corpus_view_builds")

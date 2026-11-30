"""served problems with deviation

Revision: 5b7d2e9c4a13
Revises: 82ea277cfb29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "5b7d2e9c4a13"
down_revision: str | Sequence[str] | None = "82ea277cfb29"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# as `8b31f6d2a0c7` built it, with the standing rating's deviation beside its
# score, so the replay reads both with a problem's head
SERVED_PROBLEMS = """
CREATE MATERIALIZED VIEW served_problems AS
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
    p.target_template_id,
    p.target_technique,
    p.difficulty,
    rated.score,
    rated.deviation,
    COALESCE(claimed.codes, '{}') AS codes
FROM problems p
LEFT JOIN rated ON rated.problem_id = p.id
LEFT JOIN claimed ON claimed.problem_id = p.id
WHERE p.status <> 'retired'
"""

WITHOUT_DEVIATION = """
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

SERVED_PROBLEM_CODES = """
CREATE MATERIALIZED VIEW served_problem_codes AS
SELECT served_code.code, sp.id AS problem_id, sp.difficulty, sp.score
FROM served_problems sp
CROSS JOIN unnest(sp.codes) AS served_code(code)
"""


def _rebuilt(served_problems: str) -> None:
    op.execute("DROP MATERIALIZED VIEW served_problem_codes")
    op.execute("DROP MATERIALIZED VIEW served_problems")
    op.execute(served_problems)
    op.execute(SERVED_PROBLEM_CODES)
    op.execute("CREATE UNIQUE INDEX served_problems_id_idx ON served_problems (id)")
    op.execute("CREATE INDEX served_problems_codes_idx ON served_problems USING gin (codes)")
    op.execute(
        "CREATE INDEX served_problems_target_template_id_idx"
        " ON served_problems (target_template_id, id)"
    )
    op.execute(
        "CREATE UNIQUE INDEX served_problem_codes_code_problem_id_idx"
        ' ON served_problem_codes (code, problem_id COLLATE "C")'
    )
    # built here, so the next read refreshes them at the version it finds
    op.execute(
        "DELETE FROM corpus_view_builds WHERE view IN ('served_problems', 'served_problem_codes')"
    )


def upgrade() -> None:
    _rebuilt(SERVED_PROBLEMS)


def downgrade() -> None:
    _rebuilt(WITHOUT_DEVIATION)

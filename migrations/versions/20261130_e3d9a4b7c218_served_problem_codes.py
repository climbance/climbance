"""served problem codes

Revision: e3d9a4b7c218
Revises: c4e7a1f0b952
"""

from collections.abc import Sequence

from alembic import op

revision: str = "e3d9a4b7c218"
down_revision: str | Sequence[str] | None = "c4e7a1f0b952"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# built from `served_problems`, so refreshed after it
SERVED_PROBLEM_CODES = """
CREATE MATERIALIZED VIEW served_problem_codes AS
SELECT served_code.code, sp.id AS problem_id, sp.difficulty, sp.score
FROM served_problems sp
CROSS JOIN unnest(sp.codes) AS served_code(code)
"""


def upgrade() -> None:
    op.execute(SERVED_PROBLEM_CODES)
    # a card's fill reads a code's problems by id, in the order Python sorts
    # them; unique, as a concurrent refresh needs
    op.execute(
        "CREATE UNIQUE INDEX served_problem_codes_code_problem_id_idx"
        ' ON served_problem_codes (code, problem_id COLLATE "C")'
    )


def downgrade() -> None:
    op.execute("DROP MATERIALIZED VIEW served_problem_codes")

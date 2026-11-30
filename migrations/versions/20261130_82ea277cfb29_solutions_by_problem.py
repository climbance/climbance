"""solutions by problem

Revision: 82ea277cfb29
Revises: e3d9a4b7c218
"""

from collections.abc import Sequence

from alembic import op

revision: str = "82ea277cfb29"
down_revision: str | Sequence[str] | None = "e3d9a4b7c218"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index("solutions_problem_id_idx", "solutions", ["problem_id"], unique=False)


def downgrade() -> None:
    op.drop_index("solutions_problem_id_idx", table_name="solutions")

"""served problems by target

Revision: c4e7a1f0b952
Revises: 8b31f6d2a0c7
"""

from collections.abc import Sequence

from alembic import op

revision: str = "c4e7a1f0b952"
down_revision: str | Sequence[str] | None = "8b31f6d2a0c7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # the pick's problem written for a due template, read per template
    op.execute(
        "CREATE INDEX served_problems_target_template_id_idx"
        " ON served_problems (target_template_id, id)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX served_problems_target_template_id_idx")

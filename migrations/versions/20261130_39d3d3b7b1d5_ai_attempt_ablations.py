"""ai attempt ablations

Revision: 39d3d3b7b1d5
Revises: 6bc0d1d0ee2d
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "39d3d3b7b1d5"
down_revision: str | Sequence[str] | None = "6bc0d1d0ee2d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_attempt_ablations",
        sa.Column("ai_attempt_grading_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("stage", sa.Text(), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("score_low", sa.Float(), nullable=False),
        sa.Column("score_high", sa.Float(), nullable=False),
        sa.Column("cost_low", sa.Float(), nullable=False),
        sa.Column("cost_high", sa.Float(), nullable=False),
        sa.Column("earned", sa.Boolean(), nullable=False),
        sa.Column("error", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["ai_attempt_grading_id"],
            ["ai_attempt_gradings.id"],
            name=op.f("ai_attempt_ablations_ai_attempt_grading_id_fkey"),
        ),
        sa.PrimaryKeyConstraint(
            "ai_attempt_grading_id", "position", name=op.f("ai_attempt_ablations_pkey")
        ),
    )
    # by hand, since Alembic generates no trigger
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON ai_attempt_ablations"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def downgrade() -> None:
    op.drop_table("ai_attempt_ablations")

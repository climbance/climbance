"""ai design decisions

Revision: 97effdab308a
Revises: 39d3d3b7b1d5
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "97effdab308a"
down_revision: str | Sequence[str] | None = "39d3d3b7b1d5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_decision_measures",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("stage", sa.Text(), nullable=False),
        sa.Column("kept_score", sa.Float(), nullable=False),
        sa.Column("removed_score", sa.Float(), nullable=False),
        sa.Column("kept_cost", sa.Float(), nullable=False),
        sa.Column("removed_cost", sa.Float(), nullable=False),
        sa.Column("score_low", sa.Float(), nullable=False),
        sa.Column("score_high", sa.Float(), nullable=False),
        sa.Column("kept_wins", sa.Boolean(), nullable=False),
        sa.CheckConstraint(
            "score_low <= score_high", name=op.f("ai_decision_measures_interval_ordered_check")
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_decision_measures_ai_task_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_decision_measures_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_decision_measures_appended_key")),
    )
    op.create_index(
        op.f("ai_decision_measures_ai_task_id_idx"),
        "ai_decision_measures",
        ["ai_task_id"],
        unique=False,
    )
    op.create_table(
        "ai_decisions",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("ai_sitting_id", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("stage", sa.Text(), nullable=False),
        sa.Column("keep", sa.Boolean(), nullable=False),
        sa.Column("kept_score", sa.Float(), nullable=False),
        sa.Column("removed_score", sa.Float(), nullable=False),
        sa.Column("kept_cost", sa.Float(), nullable=False),
        sa.Column("removed_cost", sa.Float(), nullable=False),
        sa.ForeignKeyConstraint(
            ["ai_sitting_id"], ["ai_sittings.id"], name=op.f("ai_decisions_ai_sitting_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_decisions_ai_task_id_fkey")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("ai_decisions_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_decisions_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_decisions_appended_key")),
    )
    op.create_index(
        op.f("ai_decisions_ai_sitting_id_idx"), "ai_decisions", ["ai_sitting_id"], unique=False
    )
    op.create_index(
        "ai_decisions_one_per_sitting_idx", "ai_decisions", ["ai_sitting_id", "stage"], unique=True
    )
    op.create_index(op.f("ai_decisions_user_id_idx"), "ai_decisions", ["user_id"], unique=False)
    # by hand, since Alembic generates no trigger
    for table in ("ai_decision_measures", "ai_decisions"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    op.drop_index(op.f("ai_decisions_user_id_idx"), table_name="ai_decisions")
    op.drop_index("ai_decisions_one_per_sitting_idx", table_name="ai_decisions")
    op.drop_index(op.f("ai_decisions_ai_sitting_id_idx"), table_name="ai_decisions")
    op.drop_table("ai_decisions")
    op.drop_index(op.f("ai_decision_measures_ai_task_id_idx"), table_name="ai_decision_measures")
    op.drop_table("ai_decision_measures")

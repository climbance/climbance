"""ai sittings: the sitting, its attempts and their gradings

Revision: 6bc0d1d0ee2d
Revises: 17d07a0f3b24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "6bc0d1d0ee2d"
down_revision: str | Sequence[str] | None = "17d07a0f3b24"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# the AI tasks' migration created it
SET = postgresql.ENUM("visible", "hidden", name="a_i_set", create_type=False)
# append-only: `database/README.md`; a sitting is revised by its end
LOGS = ("ai_attempts", "ai_attempt_gradings", "ai_attempt_case_results")


def upgrade() -> None:
    op.create_table(
        "ai_sittings",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("hidden_gradings", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "ended_at >= started_at", name=op.f("ai_sittings_ends_after_it_starts_check")
        ),
        sa.CheckConstraint("hidden_gradings >= 1", name=op.f("ai_sittings_grades_once_check")),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_sittings_ai_task_id_fkey")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("ai_sittings_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_sittings_pkey")),
    )
    op.create_index(
        "ai_sittings_one_open_idx",
        "ai_sittings",
        ["user_id", "ai_task_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.create_index(op.f("ai_sittings_user_id_idx"), "ai_sittings", ["user_id"], unique=False)
    op.create_table(
        "ai_attempts",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("ai_sitting_id", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("set", SET, nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.CheckConstraint("code <> ''", name=op.f("ai_attempts_code_written_check")),
        sa.ForeignKeyConstraint(
            ["ai_sitting_id"], ["ai_sittings.id"], name=op.f("ai_attempts_ai_sitting_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_attempts_ai_task_id_fkey")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("ai_attempts_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_attempts_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_attempts_appended_key")),
    )
    op.create_index(
        op.f("ai_attempts_ai_sitting_id_idx"), "ai_attempts", ["ai_sitting_id"], unique=False
    )
    op.create_index(op.f("ai_attempts_user_id_idx"), "ai_attempts", ["user_id"], unique=False)
    op.create_table(
        "ai_attempt_gradings",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("ai_attempt_id", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("set", SET, nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("slice_scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("under_floor", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("fault", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "fault IS NULL OR NOT passed",
            name=op.f("ai_attempt_gradings_fault_passes_nothing_check"),
        ),
        sa.ForeignKeyConstraint(
            ["ai_attempt_id"],
            ["ai_attempts.id"],
            name=op.f("ai_attempt_gradings_ai_attempt_id_fkey"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_attempt_gradings_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_attempt_gradings_appended_key")),
    )
    op.create_index(
        op.f("ai_attempt_gradings_ai_attempt_id_idx"),
        "ai_attempt_gradings",
        ["ai_attempt_id"],
        unique=False,
    )
    op.create_table(
        "ai_attempt_case_results",
        sa.Column("ai_attempt_grading_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("case_id", sa.Text(), nullable=False),
        sa.Column("answer", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("error", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["ai_attempt_grading_id"],
            ["ai_attempt_gradings.id"],
            name=op.f("ai_attempt_case_results_ai_attempt_grading_id_fkey"),
        ),
        sa.PrimaryKeyConstraint(
            "ai_attempt_grading_id", "position", name=op.f("ai_attempt_case_results_pkey")
        ),
    )
    # by hand, since Alembic generates no trigger
    for table in LOGS:
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    op.drop_table("ai_attempt_case_results")
    op.drop_index(op.f("ai_attempt_gradings_ai_attempt_id_idx"), table_name="ai_attempt_gradings")
    op.drop_table("ai_attempt_gradings")
    op.drop_index(op.f("ai_attempts_user_id_idx"), table_name="ai_attempts")
    op.drop_index(op.f("ai_attempts_ai_sitting_id_idx"), table_name="ai_attempts")
    op.drop_table("ai_attempts")
    op.drop_index(op.f("ai_sittings_user_id_idx"), table_name="ai_sittings")
    op.drop_index(
        "ai_sittings_one_open_idx",
        table_name="ai_sittings",
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.drop_table("ai_sittings")

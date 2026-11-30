"""model recordings, and the hosted model an AI task names

Revision: b8687f6b5003
Revises: d30f8ffcaee0
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b8687f6b5003"
down_revision: str | Sequence[str] | None = "d30f8ffcaee0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "model_recordings",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ai_attempt_id", sa.Text(), nullable=True),
        sa.Column("ai_task_id", sa.Text(), nullable=True),
        sa.Column("request", sa.Text(), nullable=False),
        sa.Column("response", sa.Text(), nullable=False),
        sa.Column("tokens", sa.Integer(), nullable=False),
        sa.Column("call_id", sa.Text(), nullable=False),
        sa.CheckConstraint(
            "request <> '' AND tokens >= 0", name=op.f("model_recordings_request_named_check")
        ),
        sa.CheckConstraint(
            "(ai_attempt_id IS NULL) <> (ai_task_id IS NULL)",
            name=op.f("model_recordings_one_owner_check"),
        ),
        sa.ForeignKeyConstraint(
            ["ai_attempt_id"], ["ai_attempts.id"], name=op.f("model_recordings_ai_attempt_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("model_recordings_ai_task_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["call_id"], ["calls.id"], name=op.f("model_recordings_call_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("model_recordings_pkey")),
        sa.UniqueConstraint("appended", name=op.f("model_recordings_appended_key")),
    )
    op.create_index(
        op.f("model_recordings_ai_attempt_id_idx"),
        "model_recordings",
        ["ai_attempt_id"],
        unique=False,
    )
    op.create_index(
        op.f("model_recordings_ai_task_id_idx"), "model_recordings", ["ai_task_id"], unique=False
    )
    op.add_column("ai_tasks", sa.Column("generation_model", sa.Text(), nullable=True))
    op.add_column("ai_tasks", sa.Column("generation_effort", sa.Text(), nullable=True))
    op.add_column("ai_tasks", sa.Column("generation_pin", sa.Text(), nullable=True))
    op.add_column("ai_tasks", sa.Column("generation_temperature", sa.Float(), nullable=True))
    # by hand: Alembic compares no check constraint, and generates no trigger
    op.create_check_constraint(
        op.f("ai_tasks_generation_whole_check"),
        "ai_tasks",
        "(generation_model IS NULL) = (generation_effort IS NULL)"
        " AND (generation_model IS NULL) = (generation_pin IS NULL)"
        " AND (generation_model IS NOT NULL OR generation_temperature IS NULL)",
    )
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON model_recordings"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ai_tasks_generation_whole_check"), "ai_tasks", type_="check")
    op.drop_column("ai_tasks", "generation_temperature")
    op.drop_column("ai_tasks", "generation_pin")
    op.drop_column("ai_tasks", "generation_effort")
    op.drop_column("ai_tasks", "generation_model")
    op.drop_index(op.f("model_recordings_ai_task_id_idx"), table_name="model_recordings")
    op.drop_index(op.f("model_recordings_ai_attempt_id_idx"), table_name="model_recordings")
    op.drop_table("model_recordings")

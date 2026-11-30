"""ai task variants

Revision: 75bb2ec910f0
Revises: d30f8ffcaee0
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "75bb2ec910f0"
down_revision: str | Sequence[str] | None = "d30f8ffcaee0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_task_variants",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("slice", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("clean_code", sa.Text(), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("slice_scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("clean_score", sa.Float(), nullable=False),
        sa.Column("clean_slice_scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint(
            "name <> '' AND code <> '' AND clean_code <> ''",
            name=op.f("ai_task_variants_written_check"),
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_task_variants_ai_task_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_task_variants_pkey")),
        sa.UniqueConstraint(
            "ai_task_id", "name", name=op.f("ai_task_variants_ai_task_id_name_key")
        ),
        sa.UniqueConstraint("appended", name=op.f("ai_task_variants_appended_key")),
    )
    op.create_index(
        op.f("ai_task_variants_ai_task_id_idx"), "ai_task_variants", ["ai_task_id"], unique=False
    )
    op.add_column("ai_sittings", sa.Column("ai_task_variant_id", sa.Text(), nullable=True))
    op.drop_index(
        op.f("ai_sittings_one_open_idx"),
        table_name="ai_sittings",
        postgresql_where="(ended_at IS NULL)",
    )
    op.create_index(
        "ai_sittings_one_open_idx",
        "ai_sittings",
        ["user_id", "ai_task_id", "ai_task_variant_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
        postgresql_nulls_not_distinct=True,
    )
    op.create_foreign_key(
        op.f("ai_sittings_ai_task_variant_id_fkey"),
        "ai_sittings",
        "ai_task_variants",
        ["ai_task_variant_id"],
        ["id"],
    )
    # by hand, since Alembic generates no trigger
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON ai_task_variants"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ai_sittings_ai_task_variant_id_fkey"), "ai_sittings", type_="foreignkey"
    )
    op.drop_index(
        "ai_sittings_one_open_idx",
        table_name="ai_sittings",
        postgresql_where=sa.text("ended_at IS NULL"),
        postgresql_nulls_not_distinct=True,
    )
    op.create_index(
        op.f("ai_sittings_one_open_idx"),
        "ai_sittings",
        ["user_id", "ai_task_id"],
        unique=True,
        postgresql_where="(ended_at IS NULL)",
    )
    op.drop_column("ai_sittings", "ai_task_variant_id")
    op.drop_index(op.f("ai_task_variants_ai_task_id_idx"), table_name="ai_task_variants")
    op.drop_table("ai_task_variants")

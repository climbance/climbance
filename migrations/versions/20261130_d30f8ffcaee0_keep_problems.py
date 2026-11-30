"""keep problems

Revision: d30f8ffcaee0
Revises: 97effdab308a
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d30f8ffcaee0"
down_revision: str | Sequence[str] | None = "97effdab308a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "problem_keeps",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("problem_id", sa.Text(), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.CheckConstraint(
            "note ~ '\\S' AND length(note) <= 2000", name=op.f("problem_keeps_note_written_check")
        ),
        sa.ForeignKeyConstraint(
            ["problem_id"], ["problems.id"], name=op.f("problem_keeps_problem_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("problem_keeps_pkey")),
        sa.UniqueConstraint("appended", name=op.f("problem_keeps_appended_key")),
    )
    op.create_index(
        op.f("problem_keeps_problem_id_idx"), "problem_keeps", ["problem_id"], unique=False
    )
    # by hand, since Alembic generates no trigger
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON problem_keeps"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def downgrade() -> None:
    op.drop_index(op.f("problem_keeps_problem_id_idx"), table_name="problem_keeps")
    op.drop_table("problem_keeps")

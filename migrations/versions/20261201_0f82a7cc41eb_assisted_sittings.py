"""assisted sittings

Revision: 0f82a7cc41eb
Revises: 8347bbe50a3a
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0f82a7cc41eb"
down_revision: str | Sequence[str] | None = "8347bbe50a3a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

assistance = postgresql.ENUM(
    "fix", "instruction", "assisted", "seeded", name="assistance", create_type=False
)


def upgrade() -> None:
    assistance.create(op.get_bind())
    op.add_column("sittings", sa.Column("assistance", assistance))
    op.add_column("attempts", sa.Column("assistance", assistance))
    op.create_check_constraint(
        op.f("sittings_cold_unassisted_check"), "sittings", "NOT cold OR assistance IS NULL"
    )
    op.create_table(
        "assistant_turns",
        sa.Column("call_id", sa.Text(), sa.ForeignKey("calls.id"), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), unique=True),
        sa.Column("sitting_id", sa.Text(), sa.ForeignKey("sittings.id"), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("reply", sa.Text()),
        sa.Column("tokens", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("tokens >= 0", name=op.f("assistant_turns_tokens_counted_check")),
    )
    op.create_index(op.f("assistant_turns_sitting_id_idx"), "assistant_turns", ["sitting_id"])
    op.create_table(
        "assisted_runs",
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), unique=True),
        sa.Column("sitting_id", sa.Text(), sa.ForeignKey("sittings.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(op.f("assisted_runs_sitting_id_idx"), "assisted_runs", ["sitting_id"])
    for table in ("assistant_turns", "assisted_runs"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    op.drop_table("assisted_runs")
    op.drop_table("assistant_turns")
    op.drop_constraint(op.f("sittings_cold_unassisted_check"), "sittings", type_="check")
    op.drop_column("attempts", "assistance")
    op.drop_column("sittings", "assistance")
    assistance.drop(op.get_bind())

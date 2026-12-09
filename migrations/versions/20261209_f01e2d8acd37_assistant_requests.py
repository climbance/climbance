"""Reserve an assistant request while the provider answers."""

import sqlalchemy as sa
from alembic import op

revision = "f01e2d8acd37"
down_revision = "73ad6bbadd40"


def upgrade() -> None:
    op.create_table(
        "assistant_requests",
        sa.Column("user_id", sa.Text(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("request_id", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("assistant_requests")

"""remove invitations

Revision: 8d03167efb24
Revises: 6c7f2a19edd1
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "8d03167efb24"
down_revision: str | Sequence[str] | None = "6c7f2a19edd1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ROLE = postgresql.ENUM("learner", "author", name="role", create_type=False)


def upgrade() -> None:
    op.drop_table("invitations")
    ROLE.drop(op.get_bind())


def downgrade() -> None:
    ROLE.create(op.get_bind())
    op.create_table(
        "invitations",
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("role", ROLE, server_default="learner", nullable=False),
        sa.CheckConstraint(
            "email = lower(email) AND email <> ''", name=op.f("invitations_email_lowercased_check")
        ),
        sa.PrimaryKeyConstraint("email", name=op.f("invitations_pkey")),
    )

"""optional topics

Revision: 8347bbe50a3a
Revises: d61f0a8e3b47
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "8347bbe50a3a"
down_revision: str | Sequence[str] | None = "d61f0a8e3b47"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "topics", sa.Column("optional", sa.Boolean(), server_default=sa.false(), nullable=False)
    )
    op.drop_column("topics", "tier")
    op.execute("UPDATE corpus_version SET version = version + 1")


def downgrade() -> None:
    op.add_column("topics", sa.Column("tier", sa.Integer(), server_default="1", nullable=False))
    op.alter_column("topics", "tier", server_default=None)
    op.drop_column("topics", "optional")
    op.execute("UPDATE corpus_version SET version = version + 1")

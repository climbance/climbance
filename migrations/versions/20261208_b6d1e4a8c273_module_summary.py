"""module summary

Revision: b6d1e4a8c273
Revises: 43f4e9f4fc67
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b6d1e4a8c273"
down_revision: str | Sequence[str] | None = "43f4e9f4fc67"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("modules", sa.Column("summary", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("modules", "summary")

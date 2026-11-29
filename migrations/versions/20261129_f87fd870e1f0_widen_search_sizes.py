"""widen the search sizes to bigint: a digit DP bounds its input near 10^18

Revision: f87fd870e1f0
Revises: b5e1c8d3a207
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f87fd870e1f0"
down_revision: str | Sequence[str] | None = "b5e1c8d3a207"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "drafts",
        "largest",
        existing_type=sa.INTEGER(),
        type_=sa.BigInteger(),
        existing_nullable=True,
    )
    op.alter_column(
        "site_outcomes",
        "separating",
        existing_type=sa.INTEGER(),
        type_=sa.BigInteger(),
        existing_nullable=True,
    )
    op.alter_column(
        "site_outcomes",
        "largest",
        existing_type=sa.INTEGER(),
        type_=sa.BigInteger(),
        existing_nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "site_outcomes",
        "largest",
        existing_type=sa.BigInteger(),
        type_=sa.INTEGER(),
        existing_nullable=True,
    )
    op.alter_column(
        "site_outcomes",
        "separating",
        existing_type=sa.BigInteger(),
        type_=sa.INTEGER(),
        existing_nullable=True,
    )
    op.alter_column(
        "drafts",
        "largest",
        existing_type=sa.BigInteger(),
        type_=sa.INTEGER(),
        existing_nullable=True,
    )

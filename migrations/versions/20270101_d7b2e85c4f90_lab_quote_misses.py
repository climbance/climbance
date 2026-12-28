"""Why each wrong quote of a checked case was wrong."""

import sqlalchemy as sa
from alembic import op

revision = "d7b2e85c4f90"
down_revision = "d4b1e6f09a37"


def upgrade() -> None:
    op.add_column(
        "lab_check_cases",
        sa.Column("quotes", sa.JSON(), server_default="{}", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("lab_check_cases", "quotes")

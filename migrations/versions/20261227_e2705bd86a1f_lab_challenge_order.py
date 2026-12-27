"""Each challenge's place in the authored order."""

import sqlalchemy as sa
from alembic import op

revision = "e2705bd86a1f"
down_revision = "9b41c7e2d08f"


def upgrade() -> None:
    # the next seed gives each challenge its place
    op.add_column(
        "lab_challenges", sa.Column("position", sa.Integer(), nullable=False, server_default="0")
    )
    op.alter_column("lab_challenges", "position", server_default=None)


def downgrade() -> None:
    op.drop_column("lab_challenges", "position")

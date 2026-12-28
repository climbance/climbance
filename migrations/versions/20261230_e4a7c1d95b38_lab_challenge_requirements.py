"""The requirements of each challenge."""

import sqlalchemy as sa
from alembic import op

revision = "e4a7c1d95b38"
down_revision = "c93a6f1e7d42"


def upgrade() -> None:
    # the next seed gives each challenge its own
    op.add_column(
        "lab_challenges",
        sa.Column("requirements", sa.ARRAY(sa.Text()), nullable=False, server_default="{}"),
    )
    op.alter_column("lab_challenges", "requirements", server_default=None)


def downgrade() -> None:
    op.drop_column("lab_challenges", "requirements")

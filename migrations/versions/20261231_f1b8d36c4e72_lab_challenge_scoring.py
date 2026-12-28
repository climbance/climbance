"""The cases of each challenge's check, and what its requirements judge."""

import sqlalchemy as sa
from alembic import op

revision = "f1b8d36c4e72"
down_revision = "a8d2f4b71c60"


def upgrade() -> None:
    op.add_column("lab_challenges", sa.Column("scoring", sa.JSON()))


def downgrade() -> None:
    op.drop_column("lab_challenges", "scoring")

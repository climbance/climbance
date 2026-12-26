"""What JSON a lab's call asked a model for."""

import sqlalchemy as sa
from alembic import op

revision = "c5a1d92e7f38"
down_revision = "b92e4a7c1d05"


def upgrade() -> None:
    op.add_column("lab_model_calls", sa.Column("expects", sa.JSON()))


def downgrade() -> None:
    op.drop_column("lab_model_calls", "expects")

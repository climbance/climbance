"""The challenges seeded from the private content."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "a4d17c90be52"
down_revision = "6d2e8b41f7a9"


def upgrade() -> None:
    op.create_table(
        "lab_challenges",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("goal", sa.Text(), nullable=False),
        sa.Column("system", postgresql.JSON(), nullable=False),
        sa.Column("inputs", postgresql.JSON(), nullable=False),
        sa.Column("draft", sa.Boolean(), nullable=False),
        sa.Column("retired", sa.Boolean(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("lab_challenges")

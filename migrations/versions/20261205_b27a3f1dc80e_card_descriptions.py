"""add card descriptions

Revision: b27a3f1dc80e
Revises: 8d03167efb24
"""

import sqlalchemy as sa
from alembic import op

revision = "b27a3f1dc80e"
down_revision = "8d03167efb24"


def upgrade() -> None:
    op.add_column("cards", sa.Column("description", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("cards", "description")

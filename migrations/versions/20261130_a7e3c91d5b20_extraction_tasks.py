"""extraction tasks

Revision: a7e3c91d5b20
Revises: 5b7d2e9c4a13
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a7e3c91d5b20"
down_revision: str | Sequence[str] | None = "5b7d2e9c4a13"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE a_i_task_kind ADD VALUE IF NOT EXISTS 'extraction'")
    op.add_column(
        "ai_tasks", sa.Column("extraction_schema", postgresql.JSONB(astext_type=sa.Text()))
    )


def downgrade() -> None:
    op.drop_column("ai_tasks", "extraction_schema")

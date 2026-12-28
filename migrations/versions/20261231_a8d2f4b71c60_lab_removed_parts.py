"""A part taken off a lab's canvas, whose name is free for another."""

import sqlalchemy as sa
from alembic import op

revision = "a8d2f4b71c60"
down_revision = "e4a7c1d95b38"


def upgrade() -> None:
    op.add_column(
        "lab_parts", sa.Column("removed", sa.Boolean(), nullable=False, server_default="false")
    )
    op.drop_constraint("lab_parts_lab_id_name_key", "lab_parts")
    op.create_index(
        "lab_parts_name_idx",
        "lab_parts",
        ["lab_id", "name"],
        unique=True,
        postgresql_where=sa.text("NOT removed"),
    )


def downgrade() -> None:
    op.drop_index("lab_parts_name_idx", "lab_parts")
    # a removed part could share its name with another
    op.execute("UPDATE lab_parts SET name = left(id || '_' || name, 64) WHERE removed")
    op.create_unique_constraint("lab_parts_lab_id_name_key", "lab_parts", ["lab_id", "name"])
    op.drop_column("lab_parts", "removed")

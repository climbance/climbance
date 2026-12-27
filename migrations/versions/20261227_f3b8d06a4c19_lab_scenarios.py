"""The scenario a lab was created from, and the page's id for the creation."""

import sqlalchemy as sa
from alembic import op

revision = "f3b8d06a4c19"
down_revision = "c5a1d92e7f38"


def upgrade() -> None:
    # every lab so far was copied from the open lab's system
    op.add_column(
        "labs", sa.Column("scenario", sa.Text(), nullable=False, server_default="open-lab")
    )
    op.alter_column("labs", "scenario", server_default=None)
    op.add_column("labs", sa.Column("client_id", sa.Text()))
    op.create_unique_constraint("labs_user_id_client_id_key", "labs", ["user_id", "client_id"])


def downgrade() -> None:
    op.drop_constraint("labs_user_id_client_id_key", "labs", type_="unique")
    op.drop_column("labs", "client_id")
    op.drop_column("labs", "scenario")

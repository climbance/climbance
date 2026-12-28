"""Which worker's revision a copied worker was made from."""

import sqlalchemy as sa
from alembic import op

revision = "e7a2c94f5b18"
down_revision = "d7b2e85c4f90"


def upgrade() -> None:
    op.add_column("lab_worker_revisions", sa.Column("copied_from", sa.Text()))
    op.add_column("lab_worker_revisions", sa.Column("copied_revision", sa.Integer()))
    op.create_check_constraint(
        op.f("lab_worker_revisions_copied_whole_check"),
        "lab_worker_revisions",
        "(copied_from IS NULL) = (copied_revision IS NULL)",
    )
    op.create_foreign_key(
        "lab_worker_revisions_copied_from_fkey",
        "lab_worker_revisions",
        "lab_worker_revisions",
        ["lab_id", "copied_from", "copied_revision"],
        ["lab_id", "worker", "revision"],
    )


def downgrade() -> None:
    op.drop_constraint("lab_worker_revisions_copied_from_fkey", "lab_worker_revisions")
    op.drop_constraint(op.f("lab_worker_revisions_copied_whole_check"), "lab_worker_revisions")
    op.drop_column("lab_worker_revisions", "copied_revision")
    op.drop_column("lab_worker_revisions", "copied_from")

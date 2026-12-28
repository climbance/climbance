"""A lab whose answer is not connected, and the inputs of each worker in a
revision."""

import sqlalchemy as sa
from alembic import op

revision = "c93a6f1e7d42"
down_revision = "b7e24d9c5a10"

# each after the tables that refer to it
HELD = (
    "lab_deliveries", "lab_values", "lab_model_calls", "lab_operations", "lab_requests",
    "lab_revision_connections", "lab_revision_workers", "lab_revision_parts", "lab_revisions",
    "lab_connections", "lab_inputs", "lab_worker_inputs", "lab_workers", "lab_parts", "labs",
)  # fmt: skip


def cleared() -> None:
    op.execute("SET LOCAL climb.erasing = 'on'")
    for table in HELD:
        op.execute(f"DELETE FROM {table}")
    op.execute("SET LOCAL climb.erasing = 'off'")
    # the deferred keys are checked before a table they are on can change
    op.execute("SET CONSTRAINTS ALL IMMEDIATE")


def upgrade() -> None:
    # a stored revision lacks its inputs, and every lab was a developer's
    cleared()
    for table in ("labs", "lab_revisions"):
        op.alter_column(table, "output", nullable=True)
    op.create_table(
        "lab_revision_worker_inputs",
        sa.Column("revision_id", sa.Text(), primary_key=True),
        sa.Column("worker", sa.Text(), primary_key=True),
        sa.Column("name", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("optional", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["revision_id", "worker"],
            ["lab_revision_workers.revision_id", "lab_revision_workers.id"],
            name="lab_revision_worker_inputs_revision_id_fkey",
        ),
    )
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON lab_revision_worker_inputs"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def downgrade() -> None:
    op.drop_table("lab_revision_worker_inputs")
    # a lab with no answer cannot be kept
    cleared()
    for table in ("lab_revisions", "labs"):
        op.alter_column(table, "output", nullable=False)

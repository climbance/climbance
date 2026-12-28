"""Each worker's draft apart from the code requests run, and the inputs of that
code."""

import sqlalchemy as sa
from alembic import op

revision = "c5f1a83e6b27"
down_revision = "e2705bd86a1f"

# each after the tables that refer to it. `labs` and `lab_workers` refer to one
# another, through a deferred key
HELD = (
    "lab_deliveries", "lab_values", "lab_model_calls", "lab_operations", "lab_requests",
    "lab_revision_connections", "lab_revision_workers", "lab_revision_parts", "lab_revisions",
    "lab_connections", "lab_inputs", "lab_workers", "lab_parts", "labs",
    # the next seed stores each challenge again, with its workers' inputs
    "lab_challenges",
)  # fmt: skip
ADDED = (
    ("lab_workers", "draft", sa.Text()),
    ("lab_workers", "draft_version", sa.Integer()),
    ("lab_challenges", "worker_inputs", sa.JSON()),
)


def upgrade() -> None:
    # no migration can load a worker's code, and every lab was a developer's
    op.execute("SET LOCAL climb.erasing = 'on'")
    for table in HELD:
        op.execute(f"DELETE FROM {table}")
    op.execute("SET LOCAL climb.erasing = 'off'")
    # the deferred keys are checked before a table they are on can change
    op.execute("SET CONSTRAINTS ALL IMMEDIATE")
    for table, name, kind in ADDED:
        op.add_column(table, sa.Column(name, kind, nullable=False))
    op.create_check_constraint(
        op.f("lab_workers_draft_version_counted_check"), "lab_workers", "draft_version > 0"
    )
    op.create_table(
        "lab_worker_inputs",
        sa.Column("lab_id", sa.Text(), primary_key=True),
        sa.Column("worker", sa.Text(), primary_key=True),
        sa.Column("name", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("optional", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["lab_id", "worker"],
            ["lab_workers.lab_id", "lab_workers.id"],
            name="lab_worker_inputs_lab_id_fkey",
        ),
    )


def downgrade() -> None:
    op.drop_table("lab_worker_inputs")
    for table, name, _ in ADDED:
        op.drop_column(table, name)

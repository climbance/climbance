"""Each worker's code defines `run`. The labs and the challenges stored before
have code that does not."""

from alembic import op

revision = "b7e24d9c5a10"
down_revision = "c5f1a83e6b27"

# each after the tables that refer to it
HELD = (
    "lab_deliveries", "lab_values", "lab_model_calls", "lab_operations", "lab_requests",
    "lab_revision_connections", "lab_revision_workers", "lab_revision_parts", "lab_revisions",
    "lab_connections", "lab_inputs", "lab_worker_inputs", "lab_workers", "lab_parts", "labs",
    # the next seed stores each challenge again
    "lab_challenges",
)  # fmt: skip


def upgrade() -> None:
    op.execute("SET LOCAL climb.erasing = 'on'")
    for table in HELD:
        op.execute(f"DELETE FROM {table}")
    op.execute("SET LOCAL climb.erasing = 'off'")


def downgrade() -> None:
    pass

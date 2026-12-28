"""Each code a worker had applied as a revision of that worker, which the lab
and its own revisions name."""

import sqlalchemy as sa
from alembic import op

revision = "d4b1e6f09a37"
down_revision = "c5e9a07b3d16"

# each after the tables that refer to it
HELD = (
    "lab_check_cases", "lab_checks",
    "lab_deliveries", "lab_values", "lab_model_calls", "lab_operations", "lab_requests",
    "lab_revision_connections", "lab_revision_worker_inputs", "lab_revision_workers",
    "lab_revision_parts", "lab_revisions",
    "lab_connections", "lab_inputs", "lab_worker_inputs", "lab_workers", "lab_parts", "labs",
)  # fmt: skip
REVISION = [
    "lab_worker_revisions.lab_id",
    "lab_worker_revisions.worker",
    "lab_worker_revisions.revision",
]


def upgrade() -> None:
    # every lab was a developer's, and code applied but never run is lost
    op.execute("SET LOCAL climb.erasing = 'on'")
    for table in HELD:
        op.execute(f"DELETE FROM {table}")
    op.execute("SET LOCAL climb.erasing = 'off'")
    # the deferred keys are checked before a table they are on can change
    op.execute("SET CONSTRAINTS ALL IMMEDIATE")

    op.drop_table("lab_worker_inputs")
    op.drop_table("lab_revision_worker_inputs")
    op.create_table(
        "lab_worker_revisions",
        sa.Column("lab_id", sa.Text(), primary_key=True),
        sa.Column("worker", sa.Text(), primary_key=True),
        sa.Column("revision", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["lab_id", "worker"],
            ["lab_parts.lab_id", "lab_parts.id"],
            name="lab_worker_revisions_lab_id_fkey",
        ),
        sa.UniqueConstraint("appended", name="lab_worker_revisions_appended_key"),
        sa.CheckConstraint(
            "revision > 0", name=op.f("lab_worker_revisions_revision_counted_check")
        ),
    )
    op.create_table(
        "lab_worker_revision_inputs",
        sa.Column("lab_id", sa.Text(), primary_key=True),
        sa.Column("worker", sa.Text(), primary_key=True),
        sa.Column("worker_revision", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("name", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("optional", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["lab_id", "worker", "worker_revision"],
            REVISION,
            name="lab_worker_revision_inputs_lab_id_fkey",
        ),
    )
    for table in ("lab_worker_revisions", "lab_worker_revision_inputs"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )

    op.drop_column("lab_workers", "code")
    # drops the check on it too
    op.drop_column("lab_workers", "version")
    op.add_column("lab_workers", sa.Column("worker_revision", sa.Integer(), nullable=False))
    op.create_foreign_key(
        "lab_workers_worker_revision_fkey",
        "lab_workers",
        "lab_worker_revisions",
        ["lab_id", "id", "worker_revision"],
        ["lab_id", "worker", "revision"],
    )

    op.create_unique_constraint("lab_revisions_id_lab_id_key", "lab_revisions", ["id", "lab_id"])
    op.drop_column("lab_revision_workers", "code")
    op.add_column("lab_revision_workers", sa.Column("lab_id", sa.Text(), nullable=False))
    op.add_column(
        "lab_revision_workers", sa.Column("worker_revision", sa.Integer(), nullable=False)
    )
    op.create_foreign_key(
        "lab_revision_workers_lab_id_fkey",
        "lab_revision_workers",
        "lab_revisions",
        ["revision_id", "lab_id"],
        ["id", "lab_id"],
    )
    op.create_foreign_key(
        "lab_revision_workers_worker_revision_fkey",
        "lab_revision_workers",
        "lab_worker_revisions",
        ["lab_id", "id", "worker_revision"],
        ["lab_id", "worker", "revision"],
    )


def downgrade() -> None:
    raise NotImplementedError("the earlier tables held no revision of a worker")

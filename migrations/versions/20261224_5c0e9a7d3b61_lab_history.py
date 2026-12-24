"""The lab's revisions, requests and operations."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "5c0e9a7d3b61"
down_revision = "dbc8a0fa13ab"

# children after the rows they name
TABLES = (
    "lab_revisions", "lab_revision_workers", "lab_connections", "lab_requests", "lab_operations",
)  # fmt: skip
WORKER = ["lab_revision_workers.revision_id", "lab_revision_workers.name"]


def upgrade() -> None:
    op.create_table(
        "lab_revisions",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("revision", sa.Text(), nullable=False),
        sa.Column("inputs", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("output", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="lab_revisions_user_id_fkey"),
        sa.UniqueConstraint("appended", name="lab_revisions_appended_key"),
        sa.UniqueConstraint("user_id", "revision", name="lab_revisions_user_id_revision_key"),
    )
    op.create_table(
        "lab_revision_workers",
        sa.Column("revision_id", sa.Text(), primary_key=True),
        sa.Column("name", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["revision_id"], ["lab_revisions.id"], name="lab_revision_workers_revision_id_fkey"
        ),
    )
    op.create_foreign_key(
        "lab_revisions_output_fkey", "lab_revisions", "lab_revision_workers",
        ["id", "output"], ["revision_id", "name"], deferrable=True, initially="DEFERRED",
    )  # fmt: skip
    op.create_table(
        "lab_connections",
        sa.Column("revision_id", sa.Text(), primary_key=True),
        sa.Column("worker", sa.Text(), primary_key=True),
        sa.Column("input", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["revision_id", "worker"], WORKER, name="lab_connections_revision_id_fkey"
        ),
    )
    op.create_table(
        "lab_requests",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("client_id", sa.Text(), nullable=False),
        sa.Column("revision_id", sa.Text(), nullable=False),
        sa.Column("inputs", postgresql.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="lab_requests_user_id_fkey"),
        sa.ForeignKeyConstraint(
            ["revision_id"], ["lab_revisions.id"], name="lab_requests_revision_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_requests_appended_key"),
        sa.UniqueConstraint("user_id", "client_id", name="lab_requests_user_id_client_id_key"),
        sa.CheckConstraint("client_id <> ''", name=op.f("lab_requests_client_named_check")),
    )
    op.create_index("lab_requests_revision_id_idx", "lab_requests", ["revision_id"])
    op.create_table(
        "lab_operations",
        sa.Column("request_id", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), primary_key=True),
        sa.Column("revision_id", sa.Text(), nullable=False),
        sa.Column("worker", sa.Text(), nullable=False),
        sa.Column("output", postgresql.JSON()),
        sa.Column("cut_from", sa.Integer()),
        sa.Column("error", sa.Text()),
        sa.Column("simulated_seconds", sa.Double()),
        sa.ForeignKeyConstraint(
            ["request_id"], ["lab_requests.id"], name="lab_operations_request_id_fkey"
        ),
        sa.ForeignKeyConstraint(
            ["revision_id", "worker"], WORKER, name="lab_operations_revision_id_fkey"
        ),
        sa.CheckConstraint(
            "(output IS NULL) <> (error IS NULL)",
            name=op.f("lab_operations_answered_or_failed_check"),
        ),
        sa.CheckConstraint(
            "cut_from IS NULL OR output IS NOT NULL",
            name=op.f("lab_operations_only_an_output_is_cut_check"),
        ),
        sa.CheckConstraint(
            "simulated_seconds >= 0", name=op.f("lab_operations_time_counted_check")
        ),
    )
    for table in TABLES:
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    op.drop_constraint("lab_revisions_output_fkey", "lab_revisions", type_="foreignkey")
    for table in reversed(TABLES):
        op.drop_table(table)

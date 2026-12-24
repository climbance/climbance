"""A request as it runs on the lab's clock: its operations, values and
deliveries."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "e7d03b58c1f6"
down_revision = "a41f7c20be95"

ENDED = ("finished", "failed", "cancelled", "interrupted")
REQUEST = postgresql.ENUM("running", *ENDED, name="request_state", create_type=False)
OPERATION = postgresql.ENUM(
    "receiving", "working", *ENDED, name="operation_state", create_type=False
)
WORKER = ["lab_revision_workers.revision_id", "lab_revision_workers.name"]
APPEND_ONLY = ("lab_values", "lab_deliveries")
COMPLETED_ONCE = ("lab_requests", "lab_operations")


def _appended() -> sa.Column[int]:
    return sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False)


def upgrade() -> None:
    # a request was recorded in a developer's database alone, so none is carried
    op.drop_table("lab_operations")
    op.drop_table("lab_requests")
    REQUEST.create(op.get_bind())
    OPERATION.create(op.get_bind())
    op.add_column("labs", sa.Column("clock", sa.Double(), server_default="0", nullable=False))
    op.create_table(
        "lab_requests",
        sa.Column("id", sa.Text(), primary_key=True),
        _appended(),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lab_id", sa.Text(), nullable=False),
        sa.Column("client_id", sa.Text(), nullable=False),
        sa.Column("revision_id", sa.Text(), nullable=False),
        sa.Column("state", REQUEST, nullable=False),
        sa.Column("started", sa.Double(), nullable=False),
        sa.Column("ended", sa.Double()),
        sa.ForeignKeyConstraint(["lab_id"], ["labs.id"], name="lab_requests_lab_id_fkey"),
        sa.ForeignKeyConstraint(
            ["revision_id"], ["lab_revisions.id"], name="lab_requests_revision_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_requests_appended_key"),
        sa.UniqueConstraint("lab_id", "client_id", name="lab_requests_lab_id_client_id_key"),
        sa.CheckConstraint("client_id <> ''", name=op.f("lab_requests_client_named_check")),
        sa.CheckConstraint(
            "(ended IS NULL) = (state = 'running')",
            name=op.f("lab_requests_ended_unless_running_check"),
        ),
        sa.CheckConstraint("ended >= started", name=op.f("lab_requests_time_counted_check")),
    )
    op.create_index("lab_requests_revision_id_idx", "lab_requests", ["revision_id"])
    op.create_index(
        "lab_requests_one_running_idx", "lab_requests", ["lab_id"],
        unique=True, postgresql_where=sa.text("state = 'running'"),
    )  # fmt: skip
    op.create_table(
        "lab_operations",
        sa.Column("id", sa.Text(), primary_key=True),
        _appended(),
        sa.Column("request_id", sa.Text(), nullable=False),
        sa.Column("revision_id", sa.Text(), nullable=False),
        sa.Column("worker", sa.Text(), nullable=False),
        sa.Column("state", OPERATION, nullable=False),
        sa.Column("started", sa.Double()),
        sa.Column("ended", sa.Double()),
        sa.Column("error", sa.Text()),
        sa.ForeignKeyConstraint(
            ["request_id"], ["lab_requests.id"], name="lab_operations_request_id_fkey"
        ),
        sa.ForeignKeyConstraint(
            ["revision_id", "worker"], WORKER, name="lab_operations_revision_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_operations_appended_key"),
        sa.CheckConstraint(
            "(ended IS NULL) = (state IN ('receiving', 'working'))",
            name=op.f("lab_operations_ended_unless_open_check"),
        ),
        sa.CheckConstraint(
            "started IS NOT NULL OR state NOT IN ('working', 'finished', 'failed')",
            name=op.f("lab_operations_started_to_work_check"),
        ),
        sa.CheckConstraint(
            "(error IS NOT NULL) = (state = 'failed')",
            name=op.f("lab_operations_error_where_failed_check"),
        ),
        sa.CheckConstraint("ended >= started", name=op.f("lab_operations_time_counted_check")),
    )
    op.create_index("lab_operations_request_id_idx", "lab_operations", ["request_id"])
    op.create_table(
        "lab_values",
        sa.Column("id", sa.Text(), primary_key=True),
        _appended(),
        sa.Column("request_id", sa.Text(), nullable=False),
        sa.Column("operation_id", sa.Text()),
        sa.Column("name", sa.Text()),
        sa.Column("value", postgresql.JSON(), nullable=False),
        sa.Column("cut_from", sa.Integer()),
        sa.ForeignKeyConstraint(
            ["request_id"], ["lab_requests.id"], name="lab_values_request_id_fkey"
        ),
        sa.ForeignKeyConstraint(
            ["operation_id"], ["lab_operations.id"], name="lab_values_operation_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_values_appended_key"),
        sa.UniqueConstraint("operation_id", name="lab_values_operation_id_key"),
        sa.CheckConstraint(
            "(operation_id IS NULL) <> (name IS NULL)",
            name=op.f("lab_values_given_or_returned_check"),
        ),
    )
    op.create_index("lab_values_request_id_idx", "lab_values", ["request_id"])
    op.create_table(
        "lab_deliveries",
        sa.Column("id", sa.Text(), primary_key=True),
        _appended(),
        sa.Column("value_id", sa.Text(), nullable=False),
        sa.Column("operation_id", sa.Text()),
        sa.Column("input", sa.Text()),
        sa.Column("sent", sa.Double(), nullable=False),
        sa.Column("arrives", sa.Double(), nullable=False),
        sa.ForeignKeyConstraint(
            ["value_id"], ["lab_values.id"], name="lab_deliveries_value_id_fkey"
        ),
        sa.ForeignKeyConstraint(
            ["operation_id"], ["lab_operations.id"], name="lab_deliveries_operation_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_deliveries_appended_key"),
        sa.UniqueConstraint("operation_id", "input", name="lab_deliveries_operation_id_input_key"),
        sa.CheckConstraint(
            "(operation_id IS NULL) = (input IS NULL)",
            name=op.f("lab_deliveries_to_an_input_or_the_answer_check"),
        ),
        sa.CheckConstraint("arrives >= sent", name=op.f("lab_deliveries_time_counted_check")),
    )
    op.create_index("lab_deliveries_value_id_idx", "lab_deliveries", ["value_id"])
    for table in APPEND_ONLY:
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )
    op.execute(
        """
        CREATE FUNCTION refuse_change_once_ended() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF TG_OP = 'DELETE' THEN
                IF current_setting('climb.erasing', true) = 'on' THEN
                    RETURN OLD;
                END IF;
            ELSIF OLD.ended IS NULL THEN
                RETURN NEW;
            END IF;
            RAISE EXCEPTION '% is completed once: % refused', TG_TABLE_NAME, TG_OP;
        END
        $$
        """
    )
    for table in COMPLETED_ONCE:
        op.execute(
            f"CREATE TRIGGER completed_once BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH ROW EXECUTE FUNCTION refuse_change_once_ended()"
        )


def downgrade() -> None:
    raise NotImplementedError("the earlier tables held a request that had already run")

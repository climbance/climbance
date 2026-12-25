"""A call stored as it is sent and completed once, and the lab's use of it."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "b92e4a7c1d05"
down_revision = "e7d03b58c1f6"

TIER = postgresql.ENUM("small", "large", name="tier", create_type=False)
STATE = postgresql.ENUM(
    "waiting", "answered", "failed", "unanswered", name="call_state", create_type=False
)
# what a call is given once it was answered or failed
OUTCOME = (
    "response",
    "error",
    "reasoning",
    "stop_reason",
    "provider",
    "input_tokens",
    "output_tokens",
    "reasoning_tokens",
    "cost",
    "elapsed_ms",
    "requests",
    "request_ms",
)


def _completed_once(table: str, function: str, open_row: str, fields: tuple[str, ...]) -> None:
    named = ", ".join(f"'{each}'" for each in fields)
    op.execute(
        f"""
        CREATE FUNCTION {function}() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF {open_row}
                AND to_jsonb(NEW) - ARRAY[{named}] = to_jsonb(OLD) - ARRAY[{named}]
            THEN
                RETURN NEW;
            END IF;
            RAISE EXCEPTION '% is completed once: % refused', TG_TABLE_NAME, TG_OP;
        END
        $$
        """
    )
    op.execute(
        f"CREATE TRIGGER completed_once BEFORE UPDATE ON {table}"
        f" FOR EACH ROW EXECUTE FUNCTION {function}()"
    )
    op.execute(
        f"CREATE TRIGGER append_only BEFORE DELETE ON {table}"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def upgrade() -> None:
    op.drop_constraint(op.f("calls_answered_or_failed_check"), "calls", type_="check")
    op.create_check_constraint(
        op.f("calls_answered_or_failed_check"), "calls", "response IS NULL OR error IS NULL"
    )
    op.execute("DROP TRIGGER append_only ON calls")
    _completed_once(
        "calls",
        "refuse_change_to_finished_call",
        "OLD.response IS NULL AND OLD.error IS NULL",
        OUTCOME,
    )
    TIER.create(op.get_bind())
    STATE.create(op.get_bind())
    op.create_table(
        "lab_model_calls",
        sa.Column("call_id", sa.Text(), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("operation_id", sa.Text(), nullable=False),
        sa.Column("tier", TIER, nullable=False),
        sa.Column("sent", sa.Double(), nullable=False),
        sa.Column("due", sa.Double(), nullable=False),
        sa.Column("state", STATE, nullable=False),
        sa.Column("error", sa.Text()),
        sa.ForeignKeyConstraint(["call_id"], ["calls.id"], name="lab_model_calls_call_id_fkey"),
        sa.ForeignKeyConstraint(
            ["operation_id"], ["lab_operations.id"], name="lab_model_calls_operation_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_model_calls_appended_key"),
        sa.CheckConstraint(
            "(error IS NOT NULL) = (state = 'failed')",
            name=op.f("lab_model_calls_error_where_failed_check"),
        ),
        sa.CheckConstraint("due >= sent", name=op.f("lab_model_calls_time_counted_check")),
    )
    op.create_index("lab_model_calls_operation_id_idx", "lab_model_calls", ["operation_id"])
    _completed_once(
        "lab_model_calls",
        "refuse_change_to_finished_lab_call",
        "OLD.state = 'waiting'",
        ("state", "error"),
    )


def downgrade() -> None:
    raise NotImplementedError("a call that never finished has no place in the earlier table")

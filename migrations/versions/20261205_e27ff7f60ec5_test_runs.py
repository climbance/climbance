"""test runs

Revision: e27ff7f60ec5
Revises: b27a3f1dc80e
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "e27ff7f60ec5"
down_revision: str | Sequence[str] | None = "b27a3f1dc80e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# both exist already: named rather than declared, so none is created
CASE_OUTCOME = postgresql.ENUM(
    "passed", "wrong", "timeout", "crashed", name="case_outcome", create_type=False
)
CASE_RULE = postgresql.ENUM(
    "equal", "close", "unordered", "unordered_close", name="case_rule", create_type=False
)
REFERENCE_OUTCOME = postgresql.ENUM("returned", "timeout", "crashed", name="reference_outcome")


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE run_kind ADD VALUE IF NOT EXISTS 'test_run'")
    op.create_table(
        "test_runs",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("sitting_id", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("cap_ms", sa.Integer(), nullable=False),
        sa.Column("runner", sa.Text(), nullable=False),
        sa.CheckConstraint("runner <> ''", name=op.f("test_runs_runner_named_check")),
        sa.CheckConstraint("cap_ms > 0", name=op.f("test_runs_capped_check")),
        sa.ForeignKeyConstraint(
            ["sitting_id"], ["sittings.id"], name=op.f("test_runs_sitting_id_fkey")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("test_runs_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("test_runs_pkey")),
        sa.UniqueConstraint("appended", name=op.f("test_runs_appended_key")),
    )
    op.create_index(op.f("test_runs_sitting_id_idx"), "test_runs", ["sitting_id"], unique=False)
    op.create_index(op.f("test_runs_user_id_idx"), "test_runs", ["user_id"], unique=False)
    op.create_table(
        "test_run_cases",
        sa.Column("test_run_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("case_id", sa.Text(), nullable=True),
        sa.Column("args", postgresql.JSONB(none_as_null=False), nullable=False),
        sa.Column("expected", postgresql.JSONB(none_as_null=False), nullable=False),
        sa.Column("reference", REFERENCE_OUTCOME, nullable=True),
        sa.Column("reference_error", sa.Text(), nullable=True),
        sa.Column("outcome", CASE_OUTCOME, nullable=True),
        sa.Column("elapsed_ms", sa.Integer(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("returned", sa.Text(), nullable=True),
        sa.Column("rule", CASE_RULE, nullable=True),
        sa.CheckConstraint(
            "(case_id IS NULL) <> (reference IS NULL)",
            name=op.f("test_run_cases_sample_or_own_check"),
        ),
        sa.CheckConstraint(
            "reference_error IS NULL OR reference = 'crashed'",
            name=op.f("test_run_cases_only_a_crashed_reference_errs_check"),
        ),
        sa.CheckConstraint(
            "outcome IS NOT NULL OR reference IN ('timeout', 'crashed')",
            name=op.f("test_run_cases_decided_where_expected_check"),
        ),
        sa.CheckConstraint(
            "error IS NULL OR outcome = 'crashed'",
            name=op.f("test_run_cases_only_a_crash_names_an_error_check"),
        ),
        sa.CheckConstraint(
            "rule IS NULL OR outcome IN ('passed', 'wrong')",
            name=op.f("test_run_cases_only_a_compared_case_ruled_check"),
        ),
        sa.CheckConstraint("elapsed_ms >= 0", name=op.f("test_run_cases_elapsed_counted_check")),
        sa.ForeignKeyConstraint(
            ["case_id"], ["test_cases.id"], name=op.f("test_run_cases_case_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["test_run_id"], ["test_runs.id"], name=op.f("test_run_cases_test_run_id_fkey")
        ),
        sa.PrimaryKeyConstraint("test_run_id", "position", name=op.f("test_run_cases_pkey")),
    )
    # by hand, since Alembic generates no trigger: `database/README.md`
    for table in ("test_runs", "test_run_cases"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    # Postgres drops no enum value, so `test_run` stays
    op.drop_table("test_run_cases")
    op.drop_index(op.f("test_runs_user_id_idx"), table_name="test_runs")
    op.drop_index(op.f("test_runs_sitting_id_idx"), table_name="test_runs")
    op.drop_table("test_runs")
    REFERENCE_OUTCOME.drop(op.get_bind())

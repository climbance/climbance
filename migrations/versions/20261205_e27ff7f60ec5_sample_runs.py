"""sample runs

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


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE run_kind ADD VALUE IF NOT EXISTS 'sample'")
    op.create_table(
        "sample_runs",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("sitting_id", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("cap_ms", sa.Integer(), nullable=False),
        sa.Column("runner", sa.Text(), nullable=False),
        sa.CheckConstraint("runner <> ''", name=op.f("sample_runs_runner_named_check")),
        sa.CheckConstraint("cap_ms > 0", name=op.f("sample_runs_capped_check")),
        sa.ForeignKeyConstraint(
            ["sitting_id"], ["sittings.id"], name=op.f("sample_runs_sitting_id_fkey")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("sample_runs_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("sample_runs_pkey")),
        sa.UniqueConstraint("appended", name=op.f("sample_runs_appended_key")),
    )
    op.create_index(op.f("sample_runs_sitting_id_idx"), "sample_runs", ["sitting_id"], unique=False)
    op.create_index(op.f("sample_runs_user_id_idx"), "sample_runs", ["user_id"], unique=False)
    op.create_table(
        "sample_run_case_results",
        sa.Column("sample_run_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("case_id", sa.Text(), nullable=False),
        sa.Column("outcome", CASE_OUTCOME, nullable=False),
        sa.Column("elapsed_ms", sa.Integer(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("returned", sa.Text(), nullable=True),
        sa.Column("rule", CASE_RULE, nullable=True),
        sa.CheckConstraint(
            "error IS NULL OR outcome = 'crashed'",
            name=op.f("sample_run_case_results_only_a_crash_names_an_error_check"),
        ),
        sa.CheckConstraint(
            "outcome NOT IN ('passed', 'wrong') OR elapsed_ms IS NOT NULL",
            name=op.f("sample_run_case_results_returned_was_timed_check"),
        ),
        sa.CheckConstraint(
            "returned IS NULL OR outcome = 'wrong'",
            name=op.f("sample_run_case_results_only_a_wrong_case_returned_check"),
        ),
        sa.CheckConstraint(
            "rule IS NULL OR outcome IN ('passed', 'wrong')",
            name=op.f("sample_run_case_results_only_a_compared_case_ruled_check"),
        ),
        sa.CheckConstraint(
            "elapsed_ms >= 0", name=op.f("sample_run_case_results_elapsed_counted_check")
        ),
        sa.ForeignKeyConstraint(
            ["case_id"], ["test_cases.id"], name=op.f("sample_run_case_results_case_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["sample_run_id"],
            ["sample_runs.id"],
            name=op.f("sample_run_case_results_sample_run_id_fkey"),
        ),
        sa.PrimaryKeyConstraint(
            "sample_run_id", "position", name=op.f("sample_run_case_results_pkey")
        ),
    )
    # by hand, since Alembic generates no trigger: `database/README.md`
    for table in ("sample_runs", "sample_run_case_results"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    # Postgres drops no enum value, so `sample` stays
    op.drop_table("sample_run_case_results")
    op.drop_index(op.f("sample_runs_user_id_idx"), table_name="sample_runs")
    op.drop_index(op.f("sample_runs_sitting_id_idx"), table_name="sample_runs")
    op.drop_table("sample_runs")

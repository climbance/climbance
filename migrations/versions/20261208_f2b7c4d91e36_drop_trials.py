"""drop trials

Revision: f2b7c4d91e36
Revises: e8a3f51c9b07
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "f2b7c4d91e36"
down_revision = "e8a3f51c9b07"

# case_outcome stays, since the verifications use it
CASE_OUTCOME = postgresql.ENUM(
    "passed", "wrong", "timeout", "crashed", name="case_outcome", create_type=False
)


def upgrade() -> None:
    # the trials' calls stay in the call log: they hold corpus statements
    # alone, and the spend they record was spent
    op.drop_index(op.f("trials_problem_id_idx"), table_name="trials")
    op.drop_table("trials")


def downgrade() -> None:
    # the table comes back empty
    op.create_table(
        "trials",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("problem_id", sa.Text(), nullable=False),
        sa.Column("try_number", sa.Integer(), nullable=False),
        sa.Column("outcome", CASE_OUTCOME, nullable=True),
        sa.Column("cases_passed", sa.Integer(), nullable=False),
        sa.Column("cases_run", sa.Integer(), nullable=False),
        sa.Column("cap_ms", sa.Integer(), nullable=False),
        sa.Column("runner", sa.Text(), nullable=False),
        sa.Column("call_id", sa.Text(), nullable=False),
        sa.CheckConstraint(
            "cases_passed <= cases_run", name=op.f("trials_passed_within_run_check")
        ),
        sa.CheckConstraint(
            "(outcome IS NULL) = (cases_run = 0)", name=op.f("trials_outcome_iff_run_check")
        ),
        sa.ForeignKeyConstraint(["call_id"], ["calls.id"], name=op.f("trials_call_id_fkey")),
        sa.ForeignKeyConstraint(
            ["problem_id"], ["problems.id"], name=op.f("trials_problem_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("trials_pkey")),
        sa.UniqueConstraint("appended", name=op.f("trials_appended_key")),
    )
    op.create_index(op.f("trials_problem_id_idx"), "trials", ["problem_id"])
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON trials"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )

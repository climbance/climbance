"""recall practices

Revision: 7d3c5e91a4b2
Revises: a3d95c1f07e2
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "7d3c5e91a4b2"
down_revision: str | Sequence[str] | None = "a3d95c1f07e2"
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
    op.create_table(
        "recall_practices",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("card_id", sa.Text(), nullable=False),
        sa.Column("template_id", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("cap_ms", sa.Integer(), nullable=False),
        sa.Column("runner", sa.Text(), nullable=False),
        sa.CheckConstraint("runner <> ''", name=op.f("recall_practices_runner_named_check")),
        sa.CheckConstraint("cap_ms > 0", name=op.f("recall_practices_capped_check")),
        sa.ForeignKeyConstraint(
            ["card_id"], ["cards.id"], name=op.f("recall_practices_card_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["template_id"],
            ["card_templates.id"],
            name=op.f("recall_practices_template_id_fkey"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("recall_practices_user_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("recall_practices_pkey")),
        sa.UniqueConstraint("appended", name=op.f("recall_practices_appended_key")),
    )
    op.create_index(
        op.f("recall_practices_user_id_idx"), "recall_practices", ["user_id"], unique=False
    )
    op.create_table(
        "recall_practice_case_results",
        sa.Column("recall_practice_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("case_id", sa.Text(), nullable=False),
        sa.Column("outcome", CASE_OUTCOME, nullable=False),
        sa.Column("elapsed_ms", sa.Integer(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("returned", sa.Text(), nullable=True),
        sa.Column("rule", CASE_RULE, nullable=True),
        sa.CheckConstraint(
            "outcome NOT IN ('passed', 'wrong') OR elapsed_ms IS NOT NULL",
            name=op.f("recall_practice_case_results_returned_was_timed_check"),
        ),
        sa.CheckConstraint(
            "error IS NULL OR outcome = 'crashed'",
            name=op.f("recall_practice_case_results_only_a_crash_names_an_error_check"),
        ),
        sa.CheckConstraint(
            "returned IS NULL OR outcome = 'wrong'",
            name=op.f("recall_practice_case_results_only_a_wrong_case_returned_check"),
        ),
        sa.CheckConstraint(
            "rule IS NULL OR outcome IN ('passed', 'wrong')",
            name=op.f("recall_practice_case_results_only_a_compared_case_ruled_check"),
        ),
        sa.CheckConstraint(
            "elapsed_ms >= 0", name=op.f("recall_practice_case_results_elapsed_counted_check")
        ),
        sa.ForeignKeyConstraint(
            ["recall_practice_id"],
            ["recall_practices.id"],
            name=op.f("recall_practice_case_results_recall_practice_id_fkey"),
        ),
        sa.PrimaryKeyConstraint(
            "recall_practice_id", "position", name=op.f("recall_practice_case_results_pkey")
        ),
    )
    # by hand, since Alembic generates no trigger: `database/README.md`
    for table in ("recall_practices", "recall_practice_case_results"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    op.drop_table("recall_practice_case_results")
    op.drop_index(op.f("recall_practices_user_id_idx"), table_name="recall_practices")
    op.drop_table("recall_practices")

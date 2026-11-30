"""token_budget: each AI task's budgets, and each grading's tokens

Revision: c55b5f300211
Revises: b8687f6b5003
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c55b5f300211"
down_revision: str | Sequence[str] | None = "b8687f6b5003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE a_i_gate ADD VALUE IF NOT EXISTS 'over_budget'")
    op.add_column("ai_attempt_case_results", sa.Column("tokens", sa.Integer(), nullable=True))
    op.add_column(
        "ai_attempt_case_results",
        sa.Column("over_budget", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.add_column("ai_attempt_gradings", sa.Column("tokens", sa.Float(), nullable=True))
    op.add_column("ai_attempt_gradings", sa.Column("most_tokens", sa.Integer(), nullable=True))
    op.add_column("ai_attempt_gradings", sa.Column("index_tokens", sa.Integer(), nullable=True))
    op.add_column("ai_attempt_gradings", sa.Column("over_budget", sa.Integer(), nullable=True))
    op.add_column("ai_gradings", sa.Column("tokens", sa.Float(), nullable=True))
    op.add_column("ai_gradings", sa.Column("most_tokens", sa.Integer(), nullable=True))
    op.add_column("ai_gradings", sa.Column("index_tokens", sa.Integer(), nullable=True))
    op.add_column("ai_gradings", sa.Column("over_budget", sa.Integer(), nullable=True))
    op.add_column("ai_tasks", sa.Column("token_budget", sa.Integer(), nullable=True))
    op.add_column("ai_tasks", sa.Column("index_budget", sa.Integer(), nullable=True))
    op.create_check_constraint(
        "budgets_positive",
        "ai_tasks",
        "(token_budget IS NULL OR token_budget > 0) AND (index_budget IS NULL OR index_budget > 0)",
    )


def downgrade() -> None:
    # Postgres drops no enum value, so `over_budget` stays
    op.drop_constraint("budgets_positive", "ai_tasks", type_="check")
    op.drop_column("ai_tasks", "index_budget")
    op.drop_column("ai_tasks", "token_budget")
    op.drop_column("ai_gradings", "over_budget")
    op.drop_column("ai_gradings", "index_tokens")
    op.drop_column("ai_gradings", "most_tokens")
    op.drop_column("ai_gradings", "tokens")
    op.drop_column("ai_attempt_gradings", "over_budget")
    op.drop_column("ai_attempt_gradings", "index_tokens")
    op.drop_column("ai_attempt_gradings", "most_tokens")
    op.drop_column("ai_attempt_gradings", "tokens")
    op.drop_column("ai_attempt_case_results", "over_budget")
    op.drop_column("ai_attempt_case_results", "tokens")

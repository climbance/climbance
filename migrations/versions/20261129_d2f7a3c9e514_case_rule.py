"""case rule: a case result names the comparison that decided it

Revision: d2f7a3c9e514
Revises: c4a81e6f2d93
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "d2f7a3c9e514"
down_revision: str | Sequence[str] | None = "c4a81e6f2d93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RULE = postgresql.ENUM(
    "equal", "close", "unordered", "unordered_close", name="case_rule", create_type=False
)
TABLES = (
    "verification_case_results",
    "attempt_verification_case_results",
    "recall_attempt_case_results",
)


def upgrade() -> None:
    RULE.create(op.get_bind())
    for table in TABLES:
        op.add_column(table, sa.Column("rule", RULE, nullable=True))
        op.create_check_constraint(
            op.f(f"{table}_only_a_compared_case_ruled_check"),
            table,
            "rule IS NULL OR outcome IN ('passed', 'wrong')",
        )


def downgrade() -> None:
    for table in TABLES:
        op.drop_constraint(op.f(f"{table}_only_a_compared_case_ruled_check"), table, type_="check")
        op.drop_column(table, "rule")
    RULE.drop(op.get_bind())

"""case tolerance: a case may admit a numeric difference

Revision: c4a81e6f2d93
Revises: f87fd870e1f0
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c4a81e6f2d93"
down_revision: str | Sequence[str] | None = "f87fd870e1f0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("test_cases", "template_cases")
BOUNDS = ("absolute_tolerance", "relative_tolerance")


def upgrade() -> None:
    for table in TABLES:
        for bound in BOUNDS:
            op.add_column(
                table, sa.Column(bound, sa.Float(), server_default=sa.text("0"), nullable=False)
            )
            op.create_check_constraint(
                op.f(f"{table}_{bound}_bounded_check"), table, f"{bound} >= 0"
            )


def downgrade() -> None:
    for table in TABLES:
        for bound in BOUNDS:
            op.drop_constraint(op.f(f"{table}_{bound}_bounded_check"), table, type_="check")
            op.drop_column(table, bound)

"""drop cold sittings

Revision: b2dad42eb63b
Revises: 7d3c5e91a4b2
"""

import sqlalchemy as sa
from alembic import op

revision = "b2dad42eb63b"
down_revision = "7d3c5e91a4b2"

CHECKS = {
    "sittings_cold_unassisted_check": "NOT cold OR assistance IS NULL",
    "sittings_limit_on_cold_check": "cold = (time_limit_sec IS NOT NULL)",
    "sittings_limit_positive_check": "time_limit_sec > 0",
}


def upgrade() -> None:
    for name in CHECKS:
        op.drop_constraint(op.f(name), "sittings", type_="check")
    op.drop_column("sittings", "time_limit_sec")
    op.drop_column("sittings", "cold")


def downgrade() -> None:
    op.add_column(
        "sittings", sa.Column("cold", sa.Boolean(), server_default=sa.text("false"), nullable=False)
    )
    op.add_column("sittings", sa.Column("time_limit_sec", sa.Integer(), nullable=True))
    for name, condition in CHECKS.items():
        op.create_check_constraint(op.f(name), "sittings", condition)

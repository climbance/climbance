"""predict the ability

Revision: a3d95c1f07e2
Revises: 4c1e9a7d2b80
"""

import sqlalchemy as sa
from alembic import op

revision = "a3d95c1f07e2"
down_revision = "4c1e9a7d2b80"


def upgrade() -> None:
    op.add_column("predictions", sa.Column("ability", sa.Double(), nullable=True))
    op.add_column("predictions", sa.Column("ability_deviation", sa.Double(), nullable=True))
    op.add_column("predictions", sa.Column("ability_settings", sa.Text(), nullable=True))
    op.alter_column("predictions", "execution_settings", nullable=True)
    op.create_check_constraint(
        op.f("predictions_ability_deviation_counted_check"),
        "predictions",
        "ability_deviation >= 0",
    )
    op.create_check_constraint(
        op.f("predictions_ability_with_its_deviation_check"),
        "predictions",
        "(ability IS NULL) = (ability_deviation IS NULL)",
    )
    op.create_check_constraint(
        op.f("predictions_second_reading_settings_named_check"),
        "predictions",
        "ability_settings IS NOT NULL OR execution_settings IS NOT NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("predictions_second_reading_settings_named_check"), "predictions", type_="check"
    )
    op.drop_constraint(
        op.f("predictions_ability_with_its_deviation_check"), "predictions", type_="check"
    )
    op.drop_constraint(
        op.f("predictions_ability_deviation_counted_check"), "predictions", type_="check"
    )
    # a prediction stored since names its ability's settings alone
    op.execute(
        "UPDATE predictions SET execution_settings = ability_settings"
        " WHERE execution_settings IS NULL"
    )
    op.alter_column("predictions", "execution_settings", nullable=False)
    op.drop_column("predictions", "ability_settings")
    op.drop_column("predictions", "ability_deviation")
    op.drop_column("predictions", "ability")

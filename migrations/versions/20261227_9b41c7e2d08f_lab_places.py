"""Where each part of a lab stands on the canvas. A page places a lab that has
no places, so the labs already stored need none."""

import sqlalchemy as sa
from alembic import op

revision = "9b41c7e2d08f"
down_revision = "a4d17c90be52"

PLACES = (("labs", "answer_x", "answer_y"), ("lab_parts", "x", "y"))


def upgrade() -> None:
    for table, x, y in PLACES:
        for column in (x, y):
            op.add_column(table, sa.Column(column, sa.Integer()))
    op.create_check_constraint(
        op.f("labs_answer_placed_whole_check"), "labs", "(answer_x IS NULL) = (answer_y IS NULL)"
    )
    op.create_check_constraint(
        op.f("lab_parts_placed_whole_check"), "lab_parts", "(x IS NULL) = (y IS NULL)"
    )


def downgrade() -> None:
    for table, x, y in PLACES:
        for column in (x, y):
            op.drop_column(table, column)

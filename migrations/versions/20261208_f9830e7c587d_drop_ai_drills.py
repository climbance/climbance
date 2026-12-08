"""drop ai drills

Revision: f9830e7c587d
Revises: b6e1d83a47c9
"""

import sqlalchemy as sa
from alembic import op

revision = "f9830e7c587d"
down_revision = "b6e1d83a47c9"

FORMATS = "'choice', 'short', 'open'"
DRILLS = "'estimate', 'metric', 'judge', 'trace'"
NO_ESTIMATE = "grade IS NULL OR estimate IS NULL"
NO_LINE = "NOT called_clean OR tapped IS NULL"


def _retyped(formats: str) -> None:
    """Postgres drops no enum value, so the type is written again."""
    op.execute("ALTER TYPE question_format RENAME TO question_format_old")
    op.execute(f"CREATE TYPE question_format AS ENUM ({formats})")
    op.execute(
        "ALTER TABLE questions ALTER COLUMN format"
        " TYPE question_format USING format::text::question_format"
    )
    op.execute("DROP TYPE question_format_old")


def upgrade() -> None:
    # a retired question keeps its row, so an earlier seed's items are still
    # stored, and only their answers name them
    stored = f"SELECT id FROM questions WHERE format IN ({DRILLS})"
    op.execute("SET LOCAL climb.erasing = 'on'")
    op.execute(f"DELETE FROM answers WHERE question_id IN ({stored})")
    op.execute("SET LOCAL climb.erasing = 'off'")
    op.execute(f"DELETE FROM questions WHERE format IN ({DRILLS})")
    op.drop_constraint("an_open_question_takes_no_estimate", "answers", type_="check")
    op.drop_constraint("a_clean_call_taps_no_line", "answers", type_="check")
    op.drop_column("answers", "located")
    op.drop_column("answers", "tapped")
    op.drop_column("answers", "called_clean")
    op.drop_column("answers", "estimate")
    _retyped(FORMATS)


def downgrade() -> None:
    # the formats and the columns come back, and the deleted rows do not
    _retyped(f"{FORMATS}, {DRILLS}")
    op.add_column("answers", sa.Column("estimate", sa.Double(), nullable=True))
    op.add_column("answers", sa.Column("called_clean", sa.Boolean(), nullable=True))
    op.add_column("answers", sa.Column("tapped", sa.Integer(), nullable=True))
    op.add_column("answers", sa.Column("located", sa.Boolean(), nullable=True))
    op.create_check_constraint("an_open_question_takes_no_estimate", "answers", NO_ESTIMATE)
    op.create_check_constraint("a_clean_call_taps_no_line", "answers", NO_LINE)

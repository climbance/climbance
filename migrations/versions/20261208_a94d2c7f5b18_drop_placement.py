"""drop placement

Revision: a94d2c7f5b18
Revises: f2b7c4d91e36
"""

from alembic import op

revision = "a94d2c7f5b18"
down_revision = "f2b7c4d91e36"

LEVELLED = "(mode IN ('exam', 'baseline', 'delayed')) = (level IS NOT NULL)"
TESTED = "(mode IN ('baseline', 'delayed')) = (module_id IS NOT NULL AND topic_id IS NOT NULL)"
TOPICAL = (
    "(mode IN ('baseline', 'delayed', 'placement'))"
    " = (module_id IS NOT NULL AND topic_id IS NOT NULL)"
)
MODES = "'next', 'review', 'filtered', 'exam', 'baseline', 'delayed'"
MEASURES = "'baseline', 'delayed'"


def _retyped(modes: str, measures: str, topical: str) -> None:
    """Postgres drops no enum value, so each type is written again. The two
    checks naming a mode are dropped across the change, since each holds the
    old type's values."""
    op.drop_constraint("an_exam_names_its_level", "stints", type_="check")
    op.drop_constraint("a_test_names_its_topic", "stints", type_="check")
    op.execute("ALTER TYPE stint_mode RENAME TO stint_mode_old")
    op.execute(f"CREATE TYPE stint_mode AS ENUM ({modes})")
    op.execute("ALTER TABLE stints ALTER COLUMN mode TYPE stint_mode USING mode::text::stint_mode")
    op.execute("DROP TYPE stint_mode_old")
    op.execute("ALTER TYPE measure RENAME TO measure_old")
    op.execute(f"CREATE TYPE measure AS ENUM ({measures})")
    op.execute("ALTER TABLE answers ALTER COLUMN measure TYPE measure USING measure::text::measure")
    op.execute("DROP TYPE measure_old")
    op.create_check_constraint("an_exam_names_its_level", "stints", LEVELLED)
    op.create_check_constraint("a_test_names_its_topic", "stints", topical)


def upgrade() -> None:
    # the schedule ignored a placement's answers, and no rule reads them now
    op.execute("SET LOCAL climb.erasing = 'on'")
    op.execute("DELETE FROM answers WHERE measure = 'placement'")
    op.execute("DELETE FROM stints WHERE mode = 'placement'")
    op.execute("SET LOCAL climb.erasing = 'off'")
    _retyped(MODES, MEASURES, TESTED)


def downgrade() -> None:
    # the values come back, and the deleted answers and stints do not
    _retyped(f"{MODES}, 'placement'", f"{MEASURES}, 'placement'", TOPICAL)

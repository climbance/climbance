"""timers

Revision: 4c1e9a7d2b80
Revises: e27ff7f60ec5
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "4c1e9a7d2b80"
down_revision: str | Sequence[str] | None = "e27ff7f60ec5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "timers",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("problem_id", sa.Text(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("stopped_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("device", sa.Text(), nullable=True),
        sa.CheckConstraint("device <> ''", name=op.f("timers_device_named_check")),
        sa.CheckConstraint(
            "stopped_at >= started_at", name=op.f("timers_stops_after_it_starts_check")
        ),
        sa.ForeignKeyConstraint(
            ["problem_id"], ["problems.id"], name=op.f("timers_problem_id_fkey")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("timers_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("timers_pkey")),
    )
    op.create_index(
        "timers_one_running_idx",
        "timers",
        ["user_id", "problem_id"],
        unique=True,
        postgresql_where=sa.text("stopped_at IS NULL"),
    )
    op.create_table(
        "timer_pauses",
        sa.Column("timer_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("until", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "until >= at", name=op.f("timer_pauses_ends_no_earlier_than_it_starts_check")
        ),
        sa.ForeignKeyConstraint(
            ["timer_id"], ["timers.id"], name=op.f("timer_pauses_timer_id_fkey")
        ),
        sa.PrimaryKeyConstraint("timer_id", "position", name=op.f("timer_pauses_pkey")),
    )
    op.add_column("attempts", sa.Column("timer_id", sa.Text(), nullable=True))
    op.create_foreign_key(
        op.f("attempts_timer_id_fkey"), "attempts", "timers", ["timer_id"], ["id"]
    )
    op.add_column("test_runs", sa.Column("timer_id", sa.Text(), nullable=True))
    op.create_foreign_key(
        op.f("test_runs_timer_id_fkey"), "test_runs", "timers", ["timer_id"], ["id"]
    )
    op.add_column("test_runs", sa.Column("problem_id", sa.Text(), nullable=True))
    # each stored run names its problem through its sitting; the append-only
    # trigger is held off for this one backfill
    op.execute("ALTER TABLE test_runs DISABLE TRIGGER append_only")
    op.execute(
        "UPDATE test_runs t SET problem_id = s.problem_id FROM sittings s WHERE s.id = t.sitting_id"
    )
    op.execute("ALTER TABLE test_runs ENABLE TRIGGER append_only")
    op.alter_column("test_runs", "problem_id", nullable=False)
    op.alter_column("test_runs", "sitting_id", nullable=True)
    op.create_foreign_key(
        op.f("test_runs_problem_id_fkey"), "test_runs", "problems", ["problem_id"], ["id"]
    )


def downgrade() -> None:
    op.drop_constraint(op.f("test_runs_problem_id_fkey"), "test_runs", type_="foreignkey")
    op.drop_column("test_runs", "problem_id")
    op.drop_constraint(op.f("test_runs_timer_id_fkey"), "test_runs", type_="foreignkey")
    op.drop_column("test_runs", "timer_id")
    op.drop_constraint(op.f("attempts_timer_id_fkey"), "attempts", type_="foreignkey")
    op.drop_column("attempts", "timer_id")
    op.drop_table("timer_pauses")
    op.drop_index("timers_one_running_idx", table_name="timers")
    op.drop_table("timers")

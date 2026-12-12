"""Count practice runs at admission, including runs still in progress."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "dbc8a0fa13ab"
down_revision = "30872b60f95a"


def upgrade() -> None:
    op.create_table(
        "run_admissions",
        sa.Column("user_id", sa.Text(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("kind", postgresql.ENUM(name="run_kind", create_type=False), primary_key=True),
        sa.Column("starts", postgresql.ARRAY(sa.DateTime(timezone=True)), nullable=False),
    )
    # Preserve the active windows across the upgrade, including assisted runs.
    op.execute("""
        INSERT INTO run_admissions (user_id, kind, starts)
        SELECT user_id, kind, array_agg(at)
        FROM (
            SELECT user_id, 'submission'::run_kind AS kind, finished_at AS at FROM attempts
            UNION ALL SELECT user_id, 'test_run', created_at FROM test_runs
            UNION ALL SELECT user_id, 'recall', created_at FROM recall_attempts
            UNION ALL SELECT user_id, 'recall', created_at FROM recall_practices
            UNION ALL SELECT user_id, kind, created_at FROM run_faults
            UNION ALL SELECT s.user_id, 'submission', r.created_at
                FROM assisted_runs r JOIN sittings s ON s.id = r.sitting_id
        ) recent
        WHERE at >= now() - interval '1 hour'
        GROUP BY user_id, kind
    """)


def downgrade() -> None:
    op.drop_table("run_admissions")

"""drop ai tasks

Revision: 43f4e9f4fc67
Revises: a94d2c7f5b18
"""

import sqlalchemy as sa
from alembic import op

revision = "43f4e9f4fc67"
down_revision = "a94d2c7f5b18"

# each table after the ones naming it
TABLES = (
    "ai_attempt_case_results",
    "ai_attempt_ablations",
    "ai_attempt_gradings",
    "model_recordings",
    "ai_decisions",
    "ai_attempts",
    "ai_sittings",
    "ai_decision_measures",
    "ai_task_variants",
    "ai_gradings",
    "ai_task_cases",
    "ai_site_outcomes",
    "ai_drafts",
    "ai_tasks",
)
ENUMS = (
    "a_i_call_site",
    "a_i_gate",
    "a_i_set",
    "a_i_task_kind",
    "a_i_task_status",
    "a_i_writing_state",
    "component",
)


def upgrade() -> None:
    conn = op.get_bind()
    # an attempt's recording names a call holding what a user's component
    # sent, and the call carries no user id: an erasure reached it through the
    # recording alone. Generation's calls hold product text, and stay
    named = list(
        conn.execute(
            sa.text("SELECT call_id FROM model_recordings WHERE ai_attempt_id IS NOT NULL")
        ).scalars()
    )
    # the setting the append-only trigger lets a delete through on
    op.execute("SET LOCAL climb.erasing = 'on'")
    op.execute("DELETE FROM assistant_turns WHERE ai_sitting_id IS NOT NULL")
    op.drop_constraint(op.f("assistant_turns_one_owner_check"), "assistant_turns", type_="check")
    op.drop_column("assistant_turns", "ai_sitting_id")
    op.alter_column("assistant_turns", "sitting_id", existing_type=sa.Text(), nullable=False)
    for table in TABLES:
        op.drop_table(table)
    for name in ENUMS:
        op.execute(f"DROP TYPE {name}")
    referencing = conn.execute(
        sa.text(
            "SELECT conrelid::regclass::text, attname FROM pg_constraint"
            " JOIN pg_attribute ON attrelid = conrelid AND attnum = ANY(conkey)"
            " WHERE contype = 'f' AND confrelid = 'calls'::regclass"
        )
    ).all()
    still = " AND ".join(
        f'NOT EXISTS (SELECT 1 FROM "{table}" WHERE "{column}" = calls.id)'
        for table, column in referencing
    )
    conn.execute(sa.text(f"DELETE FROM calls WHERE id = ANY(:named) AND {still}"), {"named": named})
    op.execute("SET LOCAL climb.erasing = 'off'")


def downgrade() -> None:
    # fourteen tables with their types, checks and triggers: the migrations
    # before this one hold their creation, and no later code reads them
    raise NotImplementedError("the AI task tables are not restored")

"""ai tasks: the task, its cases, gradings, drafts and site outcomes

Revision: 17d07a0f3b24
Revises: d2f7a3c9e514
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "17d07a0f3b24"
down_revision: str | Sequence[str] | None = "d2f7a3c9e514"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# created by hand: `a_i_gate` and `a_i_set` are each shared by two tables, and
# a table creating its own enum would create it twice
TASK_STATUS = postgresql.ENUM("created", "retired", name="a_i_task_status", create_type=False)
TASK_KIND = postgresql.ENUM("retrieval", name="a_i_task_kind", create_type=False)
WRITING_STATE = postgresql.ENUM(
    "drafted",
    "cased",
    "sliced",
    "confirmed",
    "graded",
    "landed",
    "rejected",
    name="a_i_writing_state",
    create_type=False,
)
GATE = postgresql.ENUM("no_value", "too_few", "not_separated", name="a_i_gate", create_type=False)
COMPONENT = postgresql.ENUM("reference", "baseline", name="component", create_type=False)
SET = postgresql.ENUM("visible", "hidden", name="a_i_set", create_type=False)
CALL_SITE = postgresql.ENUM("corpus", "queries", "key", name="a_i_call_site", create_type=False)
ENUMS = (TASK_STATUS, TASK_KIND, WRITING_STATE, GATE, COMPONENT, SET, CALL_SITE)
# append-only: `database/README.md`
LOGS = ("ai_task_cases", "ai_gradings", "ai_site_outcomes")


def upgrade() -> None:
    for kind in ENUMS:
        kind.create(op.get_bind())
    op.create_table(
        "ai_tasks",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", TASK_STATUS, nullable=False),
        sa.Column("kind", TASK_KIND, nullable=False),
        sa.Column("writing_id", sa.Text(), nullable=False),
        sa.Column("setting", sa.Text(), nullable=False),
        sa.Column("interface", sa.Text(), nullable=False),
        sa.Column("metric", sa.Text(), nullable=False),
        sa.Column("metric_params", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("interface_params", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("bar", sa.Float(), nullable=False),
        sa.Column("floors", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("documents", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("seed", sa.Integer(), nullable=False),
        sa.Column("visible_share", sa.Float(), nullable=False),
        sa.Column("reference_code", sa.Text(), nullable=False),
        sa.Column("baseline_code", sa.Text(), nullable=False),
        sa.Column("models", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint("setting <> '' AND writing_id <> ''", name=op.f("ai_tasks_named_check")),
        sa.CheckConstraint(
            "visible_share > 0 AND visible_share < 1", name=op.f("ai_tasks_share_between_check")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_tasks_pkey")),
        sa.UniqueConstraint("writing_id", name=op.f("ai_tasks_writing_id_key")),
    )
    op.create_table(
        "ai_drafts",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column(
            "state",
            WRITING_STATE,
            nullable=False,
        ),
        sa.Column("gate", GATE, nullable=True),
        sa.Column("ai_task_id", sa.Text(), nullable=True),
        sa.Column("body", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint(
            "(state = 'landed') = (ai_task_id IS NOT NULL)",
            name=op.f("ai_drafts_landing_names_the_task_check"),
        ),
        sa.CheckConstraint(
            "(state = 'rejected') = (gate IS NOT NULL)",
            name=op.f("ai_drafts_rejection_names_its_gate_check"),
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_drafts_ai_task_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_drafts_pkey")),
    )
    op.create_table(
        "ai_gradings",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("component", COMPONENT, nullable=False),
        sa.Column("set", SET, nullable=False),
        sa.Column("run", sa.Integer(), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("slice_scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("under_floor", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_gradings_ai_task_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_gradings_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_gradings_appended_key")),
    )
    op.create_index(op.f("ai_gradings_ai_task_id_idx"), "ai_gradings", ["ai_task_id"], unique=False)
    op.create_table(
        "ai_task_cases",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("input", sa.Text(), nullable=False),
        sa.Column("expected", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("slice", sa.Text(), nullable=False),
        sa.Column("set", SET, nullable=False),
        sa.CheckConstraint(
            "input <> '' AND cardinality(expected) > 0",
            name=op.f("ai_task_cases_case_written_check"),
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_task_cases_ai_task_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_task_cases_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_task_cases_appended_key")),
    )
    op.create_index(
        op.f("ai_task_cases_ai_task_id_idx"), "ai_task_cases", ["ai_task_id"], unique=False
    )
    op.create_table(
        "ai_site_outcomes",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("site", CALL_SITE, nullable=False),
        sa.Column("writing_id", sa.Text(), nullable=False),
        sa.Column("ai_task_id", sa.Text(), nullable=True),
        sa.Column("gate", GATE, nullable=True),
        sa.Column("detail", sa.Text(), nullable=False),
        sa.Column("calls", sa.Integer(), nullable=False),
        sa.Column("dropped", sa.Integer(), nullable=False),
        sa.Column("call_id", sa.Text(), nullable=False),
        sa.CheckConstraint("writing_id <> ''", name=op.f("ai_site_outcomes_writing_named_check")),
        sa.CheckConstraint(
            "calls >= 1 AND dropped >= 0", name=op.f("ai_site_outcomes_counted_check")
        ),
        sa.ForeignKeyConstraint(
            ["ai_task_id"], ["ai_tasks.id"], name=op.f("ai_site_outcomes_ai_task_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["call_id"], ["calls.id"], name=op.f("ai_site_outcomes_call_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("ai_site_outcomes_pkey")),
        sa.UniqueConstraint("appended", name=op.f("ai_site_outcomes_appended_key")),
    )
    op.create_index(
        op.f("ai_site_outcomes_writing_id_idx"), "ai_site_outcomes", ["writing_id"], unique=False
    )
    # by hand, since Alembic generates no trigger
    for table in LOGS:
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )


def downgrade() -> None:
    op.drop_index(op.f("ai_site_outcomes_writing_id_idx"), table_name="ai_site_outcomes")
    op.drop_table("ai_site_outcomes")
    op.drop_index(op.f("ai_task_cases_ai_task_id_idx"), table_name="ai_task_cases")
    op.drop_table("ai_task_cases")
    op.drop_index(op.f("ai_gradings_ai_task_id_idx"), table_name="ai_gradings")
    op.drop_table("ai_gradings")
    op.drop_table("ai_drafts")
    op.drop_table("ai_tasks")
    for kind in ENUMS:
        kind.drop(op.get_bind())

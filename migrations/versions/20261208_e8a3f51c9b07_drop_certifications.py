"""drop certifications

Revision: e8a3f51c9b07
Revises: c41f7a9e3d52
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "e8a3f51c9b07"
down_revision = "c41f7a9e3d52"

STINT = "certification IS NULL OR (mode = 'exam' AND certification <> '')"
FOCUS = {
    "focuses_certification_a_module_or_topic_check": (
        "certification_level IS NULL OR (module_id IS NOT NULL AND subtopic_id IS NULL)"
    ),
    "focuses_level_in_range_check": "certification_level BETWEEN 0 AND 3",
}


def upgrade() -> None:
    op.drop_index(op.f("certification_exams_user_id_idx"), table_name="certification_exams")
    op.drop_table("certification_exams")
    # a certification exam's stint goes with the exam's record: read without
    # its certification, the stint would name a level exam nobody took
    op.execute("SET LOCAL climb.erasing = 'on'")
    op.execute("DELETE FROM stints WHERE certification IS NOT NULL")
    op.execute("SET LOCAL climb.erasing = 'off'")
    op.drop_constraint(op.f("stints_a_certification_names_an_exam_check"), "stints", type_="check")
    op.drop_column("stints", "certification")
    for name in FOCUS:
        op.drop_constraint(op.f(name), "focuses", type_="check")
    op.drop_column("focuses", "certification_level")
    op.drop_column("modules", "certifications")


def downgrade() -> None:
    # the columns come back empty and the table with no rows
    op.add_column(
        "modules",
        sa.Column("certifications", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column("focuses", sa.Column("certification_level", sa.Integer(), nullable=True))
    for name, rule in FOCUS.items():
        op.create_check_constraint(op.f(name), "focuses", rule)
    op.add_column("stints", sa.Column("certification", sa.Text(), nullable=True))
    op.create_check_constraint(op.f("stints_a_certification_names_an_exam_check"), "stints", STINT)
    op.create_table(
        "certification_exams",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("client_id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("device", sa.Text(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("module_id", sa.Text(), nullable=False),
        sa.Column("topic_id", sa.Text(), nullable=True),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("answered", sa.Integer(), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.CheckConstraint(
            "client_id <> '' AND device <> ''", name=op.f("certification_exams_client_named_check")
        ),
        sa.CheckConstraint(
            "level BETWEEN 0 AND 3", name=op.f("certification_exams_level_in_range_check")
        ),
        sa.CheckConstraint(
            "score BETWEEN 0 AND answered", name=op.f("certification_exams_scored_check")
        ),
        sa.ForeignKeyConstraint(
            ["module_id"], ["modules.id"], name=op.f("certification_exams_module_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["topic_id"], ["topics.id"], name=op.f("certification_exams_topic_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("certification_exams_user_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("certification_exams_pkey")),
        sa.UniqueConstraint("appended", name=op.f("certification_exams_appended_key")),
        sa.UniqueConstraint(
            "user_id", "client_id", name=op.f("certification_exams_user_id_client_id_key")
        ),
    )
    op.create_index(
        op.f("certification_exams_user_id_idx"), "certification_exams", ["user_id"], unique=False
    )
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON certification_exams"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )

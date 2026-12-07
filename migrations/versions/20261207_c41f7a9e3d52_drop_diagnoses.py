"""drop diagnoses

Revision: c41f7a9e3d52
Revises: b2dad42eb63b
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "c41f7a9e3d52"
down_revision = "b2dad42eb63b"

CAUSE = postgresql.ENUM("slip", "form", name="cause", create_type=False)
TRIGGER = (
    "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
    " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
)


def upgrade() -> None:
    conn = op.get_bind()
    # a diagnosis's call holds a user's code and carries no user id, so an
    # erasure reached it through the diagnosis alone. A mutant diagnosis's
    # call holds product code, and stays in the call log
    named = list(conn.execute(sa.text("SELECT DISTINCT call_id FROM diagnoses")).scalars())
    op.drop_index(op.f("diagnoses_attempt_id_idx"), table_name="diagnoses")
    op.drop_table("diagnoses")
    op.drop_table("mutant_diagnoses")
    CAUSE.drop(conn)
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
    # the setting the append-only trigger lets a delete through on
    op.execute("SET LOCAL climb.erasing = 'on'")
    conn.execute(sa.text(f"DELETE FROM calls WHERE id = ANY(:named) AND {still}"), {"named": named})
    op.execute("SET LOCAL climb.erasing = 'off'")


def downgrade() -> None:
    # the tables come back empty: the diagnoses and their calls are gone
    CAUSE.create(op.get_bind())
    op.create_table(
        "diagnoses",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempt_id", sa.Text(), nullable=False),
        sa.Column("cause", CAUSE, nullable=False),
        sa.Column("evidence", sa.Text(), nullable=False),
        sa.Column("call_id", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["attempt_id"], ["attempts.id"], name=op.f("diagnoses_attempt_id_fkey")
        ),
        sa.ForeignKeyConstraint(["call_id"], ["calls.id"], name=op.f("diagnoses_call_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("diagnoses_pkey")),
        sa.UniqueConstraint("appended", name=op.f("diagnoses_appended_key")),
    )
    op.create_index(op.f("diagnoses_attempt_id_idx"), "diagnoses", ["attempt_id"], unique=False)
    op.execute(TRIGGER.format(table="diagnoses"))
    op.create_table(
        "mutant_diagnoses",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("template_id", sa.Text(), nullable=False),
        sa.Column("form_digest", sa.Text(), nullable=False),
        sa.Column("code_hash", sa.Text(), nullable=False),
        sa.Column("cause", CAUSE, nullable=False),
        sa.Column("evidence", sa.Text(), nullable=False),
        sa.Column("call_id", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["call_id"], ["calls.id"], name=op.f("mutant_diagnoses_call_id_fkey")
        ),
        sa.ForeignKeyConstraint(
            ["template_id"], ["card_templates.id"], name=op.f("mutant_diagnoses_template_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("mutant_diagnoses_pkey")),
        sa.UniqueConstraint("appended", name=op.f("mutant_diagnoses_appended_key")),
    )
    op.execute(TRIGGER.format(table="mutant_diagnoses"))

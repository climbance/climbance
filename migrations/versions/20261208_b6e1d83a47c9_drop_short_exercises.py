"""drop short exercises

Revision: b6e1d83a47c9
Revises: b6d1e4a8c273
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "b6e1d83a47c9"
down_revision = "b6d1e4a8c273"

# case_outcome stays, since the verifications use it
CASE_OUTCOME = postgresql.ENUM(
    "passed", "wrong", "timeout", "crashed", name="case_outcome", create_type=False
)
ITEM_STATUS = postgresql.ENUM("served", "retired", name="item_status", create_type=False)
JSON = postgresql.JSONB(astext_type=sa.Text())
NULLABLE_JSON = postgresql.JSONB(none_as_null=True, astext_type=sa.Text())
ANSWERS = ("judgements", "fills")
ITEMS = ("judgement_items", "key_line_items", "key_line_choices")


def upgrade() -> None:
    # the answers first: each keys to the item it answered
    op.drop_table("judgements")
    op.drop_table("fills")
    op.drop_table("key_line_choices")
    op.drop_table("key_line_items")
    op.drop_table("judgement_items")
    ITEM_STATUS.drop(op.get_bind())
    # the definitions an item hid, which no other reader named
    op.drop_column("card_templates", "harness")


def _answers(table: str, item: str, *columns: sa.Column, check: sa.CheckConstraint) -> None:
    op.create_table(
        table,
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("item_id", sa.Text(), nullable=False),
        *columns,
        check,
        sa.ForeignKeyConstraint(["item_id"], [f"{item}.id"], name=op.f(f"{table}_item_id_fkey")),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f(f"{table}_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f(f"{table}_pkey")),
        sa.UniqueConstraint("appended", name=op.f(f"{table}_appended_key")),
    )
    op.create_index(op.f(f"{table}_item_id_idx"), table, ["item_id"], unique=False)
    op.create_index(op.f(f"{table}_user_id_idx"), table, ["user_id"], unique=False)


def _flaw(table: str) -> list[sa.Column | sa.CheckConstraint]:
    return [
        sa.Column("change", sa.Text(), nullable=True),
        sa.Column("case_args", NULLABLE_JSON, nullable=True),
        sa.Column("case_expected", JSON, nullable=False),
        sa.Column("outcome", CASE_OUTCOME, nullable=True),
        sa.Column("returned", JSON, nullable=False),
        sa.CheckConstraint(
            "outcome IS NULL OR outcome <> 'timeout'", name=op.f(f"{table}_no_timeout_check")
        ),
    ]


def _item(table: str, *more: sa.Column | sa.CheckConstraint) -> None:
    op.create_table(
        table,
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("template_id", sa.Text(), nullable=False),
        sa.Column("form_digest", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        *more,
        sa.Column("status", ITEM_STATUS, nullable=False),
        sa.CheckConstraint("form_digest <> '' AND code <> ''", name=op.f(f"{table}_built_check")),
        sa.ForeignKeyConstraint(
            ["template_id"], ["card_templates.id"], name=op.f(f"{table}_template_id_fkey")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f(f"{table}_pkey")),
    )
    op.create_index(op.f(f"{table}_template_id_idx"), table, ["template_id"], unique=False)


def downgrade() -> None:
    # every table comes back empty
    op.add_column(
        "card_templates",
        sa.Column(
            "harness", postgresql.ARRAY(sa.Text()), server_default=sa.text("'{}'"), nullable=False
        ),
    )
    ITEM_STATUS.create(op.get_bind())
    _item(
        "judgement_items",
        sa.Column("clean", sa.Boolean(), nullable=False),
        sa.Column("line", sa.Integer(), nullable=True),
        *_flaw("judgement_items"),
        sa.CheckConstraint(
            "clean = (line IS NULL AND change IS NULL AND case_args IS NULL AND outcome IS NULL)",
            name=op.f("judgement_items_a_flaw_names_its_line_check"),
        ),
    )
    _item(
        "key_line_items",
        sa.Column("line", sa.Integer(), nullable=False),
        sa.CheckConstraint("line >= 1", name=op.f("key_line_items_line_counted_check")),
    )
    op.create_table(
        "key_line_choices",
        sa.Column("item_id", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("correct", sa.Boolean(), nullable=False),
        *_flaw("key_line_choices"),
        sa.CheckConstraint("text <> ''", name=op.f("key_line_choices_written_check")),
        sa.CheckConstraint(
            "correct = (change IS NULL AND case_args IS NULL AND outcome IS NULL)",
            name=op.f("key_line_choices_a_wrong_choice_names_its_case_check"),
        ),
        sa.ForeignKeyConstraint(
            ["item_id"], ["key_line_items.id"], name=op.f("key_line_choices_item_id_fkey")
        ),
        sa.PrimaryKeyConstraint("item_id", "position", name=op.f("key_line_choices_pkey")),
    )
    _answers(
        "judgements",
        "judgement_items",
        sa.Column("called_clean", sa.Boolean(), nullable=False),
        sa.Column("line", sa.Integer(), nullable=True),
        check=sa.CheckConstraint(
            "called_clean = (line IS NULL)", name=op.f("judgements_a_flaw_is_tapped_check")
        ),
    )
    _answers(
        "fills",
        "key_line_items",
        sa.Column("choice", sa.Integer(), nullable=False),
        check=sa.CheckConstraint("choice >= 0", name=op.f("fills_choice_counted_check")),
    )
    for table in ANSWERS:
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )
    for table in ITEMS:
        op.execute(
            f"CREATE TRIGGER corpus_version AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE"
            f" ON {table} FOR EACH STATEMENT EXECUTE FUNCTION bump_corpus_version()"
        )

"""assistant suggestions

Revision: 6c7f2a19edd1
Revises: 0f82a7cc41eb
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from climb.assistant_reply import suggestions_in

revision: str = "6c7f2a19edd1"
down_revision: str | Sequence[str] | None = "0f82a7cc41eb"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

action = postgresql.ENUM("inserted", "run", name="suggestion_action", create_type=False)


def upgrade() -> None:
    op.alter_column("assistant_turns", "sitting_id", nullable=True)
    op.add_column(
        "assistant_turns", sa.Column("ai_sitting_id", sa.Text(), sa.ForeignKey("ai_sittings.id"))
    )
    op.create_index(op.f("assistant_turns_ai_sitting_id_idx"), "assistant_turns", ["ai_sitting_id"])
    op.create_check_constraint(
        op.f("assistant_turns_one_owner_check"),
        "assistant_turns",
        "(sitting_id IS NULL) <> (ai_sitting_id IS NULL)",
    )

    action.create(op.get_bind())
    suggestions = op.create_table(
        "assistant_suggestions",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), unique=True),
        sa.Column("call_id", sa.Text(), sa.ForeignKey("assistant_turns.call_id"), nullable=False),
        sa.Column("source_line", sa.Integer(), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("flaw", sa.Text()),
        sa.UniqueConstraint("call_id", "source_line"),
        sa.CheckConstraint(
            "source_line > 0", name=op.f("assistant_suggestions_source_line_positive_check")
        ),
    )
    op.create_table(
        "suggestion_events",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), unique=True),
        sa.Column(
            "suggestion_id", sa.Text(), sa.ForeignKey("assistant_suggestions.id"), nullable=False
        ),
        sa.Column("action", action, nullable=False),
        sa.Column("path", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(action = 'inserted') = (path IS NOT NULL)",
            name=op.f("suggestion_events_insert_names_file_check"),
        ),
    )
    op.create_index(
        op.f("suggestion_events_suggestion_id_idx"), "suggestion_events", ["suggestion_id"]
    )
    for table in ("assistant_suggestions", "suggestion_events"):
        op.execute(
            f"CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON {table}"
            " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
        )

    if not op.get_context().as_sql:
        conn = op.get_bind()
        for call_id, reply in conn.execute(
            sa.text(
                "SELECT call_id, reply FROM assistant_turns"
                " WHERE reply IS NOT NULL ORDER BY appended"
            )
        ):
            blocks = suggestions_in(call_id, reply)
            if blocks:
                conn.execute(suggestions.insert(), [one.model_dump() for one in blocks])


def downgrade() -> None:
    op.drop_table("suggestion_events")
    op.drop_table("assistant_suggestions")
    action.drop(op.get_bind())
    op.drop_constraint(op.f("assistant_turns_one_owner_check"), "assistant_turns", type_="check")
    op.drop_column("assistant_turns", "ai_sitting_id")
    op.alter_column("assistant_turns", "sitting_id", nullable=False)

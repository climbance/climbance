"""drop app tokens

Revision: 73ad6bbadd40
Revises: f9830e7c587d
"""

import sqlalchemy as sa
from alembic import op

revision = "73ad6bbadd40"
down_revision = "f9830e7c587d"


def _retyped(clients: str) -> None:
    """Postgres drops no enum value, so the type is written again."""
    op.execute("ALTER TYPE client RENAME TO client_old")
    op.execute(f"CREATE TYPE client AS ENUM ({clients})")
    op.execute("ALTER TABLE feedback ALTER COLUMN client TYPE client USING client::text::client")
    op.execute("DROP TYPE client_old")


def upgrade() -> None:
    op.drop_index(op.f("app_tokens_user_id_idx"), table_name="app_tokens")
    op.drop_table("app_tokens")
    op.drop_table("app_codes")
    # the setting the append-only trigger lets a delete through on
    op.execute("SET LOCAL climb.erasing = 'on'")
    op.execute("DELETE FROM feedback WHERE client = 'native'")
    op.execute("SET LOCAL climb.erasing = 'off'")
    _retyped("'web'")
    # only the list of signed-in devices read a session's browser
    op.drop_column("sessions", "user_agent")


def downgrade() -> None:
    # the column, the value and the tables come back, and their rows do not
    op.add_column("sessions", sa.Column("user_agent", sa.Text(), nullable=True))
    _retyped("'web', 'native'")
    op.create_table(
        "app_codes",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("challenge", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "expires_at > created_at", name=op.f("app_codes_expires_after_it_starts_check")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("app_codes_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("app_codes_pkey")),
    )
    op.create_table(
        "app_tokens",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("device", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("device <> ''", name=op.f("app_tokens_device_named_check")),
        sa.CheckConstraint(
            "revoked_at >= created_at", name=op.f("app_tokens_revoked_after_it_starts_check")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("app_tokens_user_id_fkey")),
        sa.PrimaryKeyConstraint("id", name=op.f("app_tokens_pkey")),
    )
    op.create_index(op.f("app_tokens_user_id_idx"), "app_tokens", ["user_id"], unique=False)

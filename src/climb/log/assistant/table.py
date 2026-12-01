from sqlalchemy import CheckConstraint, Column, ForeignKey, Integer, Table, Text

from climb.storage import appended_column, metadata, timestamp

assistant_turns = Table(
    "assistant_turns",
    metadata,
    Column("call_id", Text, ForeignKey("calls.id"), primary_key=True),
    appended_column(),
    Column("sitting_id", Text, ForeignKey("sittings.id"), nullable=False, index=True),
    Column("message", Text, nullable=False),
    Column("reply", Text),
    Column("tokens", Integer, nullable=False),
    Column("created_at", timestamp(), nullable=False),
    CheckConstraint("tokens >= 0", name="tokens_counted"),
)

assisted_runs = Table(
    "assisted_runs",
    metadata,
    appended_column(),
    Column("sitting_id", Text, ForeignKey("sittings.id"), nullable=False, index=True),
    Column("created_at", timestamp(), nullable=False),
)

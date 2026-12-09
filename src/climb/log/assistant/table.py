from sqlalchemy import CheckConstraint, Column, ForeignKey, Integer, Table, Text, UniqueConstraint

from climb.schema.assistant import SuggestionAction
from climb.storage import appended_column, enumerated, metadata, timestamp

assistant_requests = Table(
    "assistant_requests",
    metadata,
    Column("user_id", Text, ForeignKey("users.id"), primary_key=True),
    Column("request_id", Text, nullable=False),
    Column("expires_at", timestamp(), nullable=False),
)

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

assistant_suggestions = Table(
    "assistant_suggestions",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("call_id", Text, ForeignKey("assistant_turns.call_id"), nullable=False),
    Column("source_line", Integer, nullable=False),
    Column("code", Text, nullable=False),
    Column("flaw", Text),
    UniqueConstraint("call_id", "source_line"),
    CheckConstraint("source_line > 0", name="source_line_positive"),
)

suggestion_events = Table(
    "suggestion_events",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column(
        "suggestion_id", Text, ForeignKey("assistant_suggestions.id"), nullable=False, index=True
    ),
    Column("action", enumerated(SuggestionAction), nullable=False),
    Column("path", Text),
    Column("created_at", timestamp(), nullable=False),
    CheckConstraint("(action = 'inserted') = (path IS NOT NULL)", name="insert_names_file"),
)

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Float,
    ForeignKey,
    Index,
    Integer,
    Table,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB

from climb.schema import AISet
from climb.storage import appended_column, enumerated, metadata, timestamp

ai_sittings = Table(
    "ai_sittings",
    metadata,
    Column("id", Text, primary_key=True),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False),
    Column("ai_task_variant_id", Text, ForeignKey("ai_task_variants.id")),
    Column("started_at", timestamp(), nullable=False),
    Column("ended_at", timestamp()),
    Column("hidden_gradings", Integer, nullable=False),
    CheckConstraint("ended_at >= started_at", name="ends_after_it_starts"),
    CheckConstraint("hidden_gradings >= 1", name="grades_once"),
    # one open sitting per learner, task and planted fault: opening the page
    # again reaches it
    Index(
        "ai_sittings_one_open_idx",
        "user_id",
        "ai_task_id",
        "ai_task_variant_id",
        unique=True,
        postgresql_where=text("ended_at IS NULL"),
        postgresql_nulls_not_distinct=True,
    ),
)

ai_attempts = Table(
    "ai_attempts",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False),
    Column("ai_sitting_id", Text, ForeignKey("ai_sittings.id"), nullable=False, index=True),
    Column("created_at", timestamp(), nullable=False),
    Column("set", enumerated(AISet), nullable=False),
    Column("code", Text, nullable=False),
    CheckConstraint("code <> ''", name="code_written"),
)

ai_decisions = Table(
    "ai_decisions",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False),
    Column("ai_sitting_id", Text, ForeignKey("ai_sittings.id"), nullable=False, index=True),
    Column("created_at", timestamp(), nullable=False),
    Column("stage", Text, nullable=False),
    Column("keep", Boolean, nullable=False),
    Column("kept_score", Float, nullable=False),
    Column("removed_score", Float, nullable=False),
    Column("kept_cost", Float, nullable=False),
    Column("removed_cost", Float, nullable=False),
    # one answer a sitting: the winner is shown when the sitting ends
    Index("ai_decisions_one_per_sitting_idx", "ai_sitting_id", "stage", unique=True),
)

ai_attempt_gradings = Table(
    "ai_attempt_gradings",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("ai_attempt_id", Text, ForeignKey("ai_attempts.id"), nullable=False, index=True),
    Column("created_at", timestamp(), nullable=False),
    Column("set", enumerated(AISet), nullable=False),
    Column("score", Float, nullable=False),
    Column("slice_scores", JSONB, nullable=False),
    Column("under_floor", ARRAY(Text), nullable=False),
    Column("passed", Boolean, nullable=False),
    Column("error", Text),
    Column("fault", Text),
    Column("tokens", Float),
    Column("most_tokens", Integer),
    Column("index_tokens", Integer),
    Column("over_budget", Integer),
    CheckConstraint("fault IS NULL OR NOT passed", name="fault_passes_nothing"),
)

# a visible grading's cases, in the order the harness sent them. A hidden
# grading has none: `api/ai-sitting.md`
ai_attempt_case_results = Table(
    "ai_attempt_case_results",
    metadata,
    Column("ai_attempt_grading_id", Text, ForeignKey("ai_attempt_gradings.id"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("case_id", Text, nullable=False),
    Column("answer", ARRAY(Text), nullable=False),
    Column("score", Float, nullable=False),
    Column("error", Text),
    Column("tokens", Integer),
    Column("over_budget", Boolean, nullable=False, server_default=text("false")),
)

# a hidden grading's removed stages, in the order the harness removed them:
# `concepts/ai-activities/README.md`
ai_attempt_ablations = Table(
    "ai_attempt_ablations",
    metadata,
    Column("ai_attempt_grading_id", Text, ForeignKey("ai_attempt_gradings.id"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("stage", Text, nullable=False),
    Column("score", Float, nullable=False),
    Column("score_low", Float, nullable=False),
    Column("score_high", Float, nullable=False),
    Column("cost_low", Float, nullable=False),
    Column("cost_high", Float, nullable=False),
    Column("earned", Boolean, nullable=False),
    Column("error", Text),
)

# a hosted generation call an AI attempt or a task's landing made, which a
# regrade replays: `sandbox/README.md`. An attempt's is private log data
model_recordings = Table(
    "model_recordings",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("ai_attempt_id", Text, ForeignKey("ai_attempts.id"), index=True),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), index=True),
    Column("request", Text, nullable=False),
    Column("response", Text, nullable=False),
    Column("tokens", Integer, nullable=False),
    Column("call_id", Text, ForeignKey("calls.id"), nullable=False),
    CheckConstraint("(ai_attempt_id IS NULL) <> (ai_task_id IS NULL)", name="one_owner"),
    CheckConstraint("request <> '' AND tokens >= 0", name="request_named"),
)

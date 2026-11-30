from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Float,
    ForeignKey,
    Integer,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB

from climb.schema import (
    AICallSite,
    AIGate,
    AISet,
    AITaskKind,
    AITaskStatus,
    AIWritingState,
    Component,
)
from climb.storage import appended_column, call_column, enumerated, metadata, timestamp

ai_tasks = Table(
    "ai_tasks",
    metadata,
    Column("id", Text, primary_key=True),
    Column("created_at", timestamp(), nullable=False),
    Column("status", enumerated(AITaskStatus), nullable=False),
    Column("kind", enumerated(AITaskKind), nullable=False),
    Column("writing_id", Text, nullable=False, unique=True),
    Column("setting", Text, nullable=False),
    Column("interface", Text, nullable=False),
    Column("metric", Text, nullable=False),
    Column("metric_params", JSONB, nullable=False),
    Column("interface_params", JSONB, nullable=False),
    Column("bar", Float, nullable=False),
    Column("floors", JSONB, nullable=False),
    Column("documents", JSONB, nullable=False),
    Column("extraction_schema", JSONB),
    Column("seed", Integer, nullable=False),
    Column("visible_share", Float, nullable=False),
    Column("reference_code", Text, nullable=False),
    Column("baseline_code", Text, nullable=False),
    Column("models", JSONB, nullable=False),
    # the hosted model answering `generate`, all of it or none
    Column("generation_model", Text),
    Column("generation_effort", Text),
    Column("generation_pin", Text),
    Column("generation_temperature", Float),
    Column("token_budget", Integer),
    Column("index_budget", Integer),
    CheckConstraint("setting <> '' AND writing_id <> ''", name="named"),
    CheckConstraint("visible_share > 0 AND visible_share < 1", name="share_between"),
    CheckConstraint(
        "(generation_model IS NULL) = (generation_effort IS NULL)"
        " AND (generation_model IS NULL) = (generation_pin IS NULL)"
        " AND (generation_model IS NOT NULL OR generation_temperature IS NULL)",
        name="generation_whole",
    ),
    CheckConstraint(
        "(token_budget IS NULL OR token_budget > 0) AND (index_budget IS NULL OR index_budget > 0)",
        name="budgets_positive",
    ),
)

ai_task_cases = Table(
    "ai_task_cases",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False, index=True),
    Column("position", Integer, nullable=False),
    Column("input", Text, nullable=False),
    Column("expected", ARRAY(Text), nullable=False),
    Column("slice", Text, nullable=False),
    Column("set", enumerated(AISet), nullable=False),
    CheckConstraint("input <> '' AND cardinality(expected) > 0", name="case_written"),
)

ai_gradings = Table(
    "ai_gradings",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False, index=True),
    Column("component", enumerated(Component), nullable=False),
    Column("set", enumerated(AISet), nullable=False),
    Column("run", Integer, nullable=False),
    Column("score", Float, nullable=False),
    Column("slice_scores", JSONB, nullable=False),
    Column("under_floor", ARRAY(Text), nullable=False),
    Column("passed", Boolean, nullable=False),
    Column("tokens", Float),
    Column("most_tokens", Integer),
    Column("index_tokens", Integer),
    Column("over_budget", Integer),
)

# the reference with one stage kept and removed, on the hidden set: a design
# decision's key, `concepts/ai-activities/design-decisions.md`
ai_decision_measures = Table(
    "ai_decision_measures",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False, index=True),
    Column("stage", Text, nullable=False),
    Column("kept_score", Float, nullable=False),
    Column("removed_score", Float, nullable=False),
    Column("kept_cost", Float, nullable=False),
    Column("removed_cost", Float, nullable=False),
    Column("score_low", Float, nullable=False),
    Column("score_high", Float, nullable=False),
    Column("kept_wins", Boolean, nullable=False),
    CheckConstraint("score_low <= score_high", name="interval_ordered"),
)

# a working component and its planted fault, graded on the hidden set: the
# fix kind's task, `concepts/ai-task-grading.md`
ai_task_variants = Table(
    "ai_task_variants",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id"), nullable=False, index=True),
    Column("name", Text, nullable=False),
    Column("slice", Text, nullable=False),
    Column("code", Text, nullable=False),
    Column("clean_code", Text, nullable=False),
    Column("score", Float, nullable=False),
    Column("slice_scores", JSONB, nullable=False),
    Column("clean_score", Float, nullable=False),
    Column("clean_slice_scores", JSONB, nullable=False),
    CheckConstraint("name <> '' AND code <> '' AND clean_code <> ''", name="written"),
    UniqueConstraint("ai_task_id", "name"),
)

# working state: the AI draft's outputs as one document, since no reader
# queries inside it and a resume reads it whole
ai_drafts = Table(
    "ai_drafts",
    metadata,
    Column("id", Text, primary_key=True),
    Column("state", enumerated(AIWritingState), nullable=False),
    Column("gate", enumerated(AIGate)),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id")),
    Column("body", JSONB, nullable=False),
    CheckConstraint("(state = 'rejected') = (gate IS NOT NULL)", name="rejection_names_its_gate"),
    CheckConstraint("(state = 'landed') = (ai_task_id IS NOT NULL)", name="landing_names_the_task"),
)

ai_site_outcomes = Table(
    "ai_site_outcomes",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("site", enumerated(AICallSite), nullable=False),
    # no foreign key: a rejected writing's draft may be cleared one day
    Column("writing_id", Text, nullable=False, index=True),
    Column("ai_task_id", Text, ForeignKey("ai_tasks.id")),
    Column("gate", enumerated(AIGate)),
    Column("detail", Text, nullable=False),
    Column("calls", Integer, nullable=False),
    Column("dropped", Integer, nullable=False),
    call_column(nullable=False),
    CheckConstraint("writing_id <> ''", name="writing_named"),
    CheckConstraint("calls >= 1 AND dropped >= 0", name="counted"),
)

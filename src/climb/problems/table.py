from sqlalchemy import BigInteger, CheckConstraint, Column, ForeignKey, Table, Text

from climb.schema import ProblemDifficulty, ProblemStatus, RetirementReason
from climb.storage import appended_column, call_column, enumerated, metadata, timestamp

# `techniques` has no column: it is derived from the solution claims, and the
# problem store refuses a record carrying it
problems = Table(
    "problems",
    metadata,
    Column("id", Text, primary_key=True),
    Column("title", Text, nullable=False),
    Column("slug", Text, nullable=False, unique=True),
    Column("difficulty", enumerated(ProblemDifficulty)),
    Column("statement", Text, nullable=False),
    Column("target_template_id", Text, ForeignKey("card_templates.id")),
    Column("target_technique", Text),
    Column("status", enumerated(ProblemStatus), nullable=False),
    Column("retired_reason", enumerated(RetirementReason)),
    # the engine wrote every problem, so every one names its call
    call_column(nullable=False),
    CheckConstraint("statement ~ '\\S'", name="statement_written"),
    CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name="slug_spelled"),
    CheckConstraint("target_template_id <> '' AND target_technique <> ''", name="target_named"),
    CheckConstraint(
        "(target_template_id IS NULL) <> (target_technique IS NULL)", name="one_target"
    ),
    CheckConstraint(
        "(status = 'retired') = (retired_reason IS NOT NULL)", name="retirement_names_its_reason"
    ),
)


# the author keeping a problem served after reading its retirement requests:
# `api/retirement-requests.md`
problem_keeps = Table(
    "problem_keeps",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("problem_id", Text, ForeignKey("problems.id"), nullable=False, index=True),
    Column("note", Text, nullable=False),
    CheckConstraint("note ~ '\\S' AND length(note) <= 2000", name="note_written"),
)


# the corpus version each corpus view was last refreshed at: `api/README.md`,
# Corpus reads
corpus_view_builds = Table(
    "corpus_view_builds",
    metadata,
    Column("view", Text, primary_key=True),
    Column("version", BigInteger, nullable=False),
)

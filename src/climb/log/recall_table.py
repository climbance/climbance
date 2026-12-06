"""The recall trainer's tables: each graded recall and each practice run after
it, with how its cases went. `api/recall.md`."""

from sqlalchemy import CheckConstraint, Column, ForeignKey, Integer, Table, Text
from sqlalchemy.dialects.postgresql import ARRAY

from climb.schema import CaseOutcome, CaseRule, Hint
from climb.storage import appended_column, enumerated, metadata, timestamp

recall_attempts = Table(
    "recall_attempts",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    Column("card_id", Text, ForeignKey("cards.id"), nullable=False),
    Column("template_id", Text, ForeignKey("card_templates.id"), nullable=False, index=True),
    Column("code", Text, nullable=False),  # empty where the user ran a blank file
    # taken in the order the trainer offers them, which the record checks
    Column("hints", ARRAY(enumerated(Hint)), nullable=False),
    Column("cap_ms", Integer, nullable=False),
    Column("runner", Text, nullable=False),
    CheckConstraint("cap_ms > 0", name="capped"),
    CheckConstraint("runner <> ''", name="runner_named"),
)

# the shape a run's results always take. `case_id` names the template's case by
# its position rather than by a key: a re-seed rewrites a template's cases
# whole, and a foreign key would refuse the card its next seeding
recall_attempt_case_results = Table(
    "recall_attempt_case_results",
    metadata,
    Column("recall_attempt_id", Text, ForeignKey("recall_attempts.id"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("case_id", Text, nullable=False),
    Column("outcome", enumerated(CaseOutcome), nullable=False),
    Column("elapsed_ms", Integer),
    Column("error", Text),
    Column("returned", Text),
    Column("rule", enumerated(CaseRule)),
    CheckConstraint(
        "outcome NOT IN ('passed', 'wrong') OR elapsed_ms IS NOT NULL", name="returned_was_timed"
    ),
    CheckConstraint("error IS NULL OR outcome = 'crashed'", name="only_a_crash_names_an_error"),
    CheckConstraint("returned IS NULL OR outcome = 'wrong'", name="only_a_wrong_case_returned"),
    CheckConstraint(
        "rule IS NULL OR outcome IN ('passed', 'wrong')", name="only_a_compared_case_ruled"
    ),
    CheckConstraint("elapsed_ms >= 0", name="elapsed_counted"),
)

# a form run again after its graded recall, which no schedule reads as a review:
# `api/recall.md`
recall_practices = Table(
    "recall_practices",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    Column("card_id", Text, ForeignKey("cards.id"), nullable=False),
    Column("template_id", Text, ForeignKey("card_templates.id"), nullable=False),
    Column("code", Text, nullable=False),
    Column("cap_ms", Integer, nullable=False),
    Column("runner", Text, nullable=False),
    CheckConstraint("cap_ms > 0", name="capped"),
    CheckConstraint("runner <> ''", name="runner_named"),
)

# as `recall_attempt_case_results`, a case named by its position
recall_practice_case_results = Table(
    "recall_practice_case_results",
    metadata,
    Column("recall_practice_id", Text, ForeignKey("recall_practices.id"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("case_id", Text, nullable=False),
    Column("outcome", enumerated(CaseOutcome), nullable=False),
    Column("elapsed_ms", Integer),
    Column("error", Text),
    Column("returned", Text),
    Column("rule", enumerated(CaseRule)),
    CheckConstraint(
        "outcome NOT IN ('passed', 'wrong') OR elapsed_ms IS NOT NULL", name="returned_was_timed"
    ),
    CheckConstraint("error IS NULL OR outcome = 'crashed'", name="only_a_crash_names_an_error"),
    CheckConstraint("returned IS NULL OR outcome = 'wrong'", name="only_a_wrong_case_returned"),
    CheckConstraint(
        "rule IS NULL OR outcome IN ('passed', 'wrong')", name="only_a_compared_case_ruled"
    ),
    CheckConstraint("elapsed_ms >= 0", name="elapsed_counted"),
)

"""corpus version

Revision: 5e0c2a91d7b4
Revises: c55b5f300211
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5e0c2a91d7b4"
down_revision: str | Sequence[str] | None = "c55b5f300211"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# the tables a served read of the corpus or the content folds: `api/snapshot.md`
VERSIONED = (
    "modules",
    "topics",
    "subtopics",
    "questions",
    "lessons",
    "concepts",
    "diagrams",
    "cards",
    "card_templates",
    "template_cases",
    "card_requirements",
    "problems",
    "problem_keeps",
    "test_cases",
    "solutions",
    "solution_claims",
    "template_matches",
    "difficulty_corrections",
    "difficulty_ratings",
    "difficulty_rating_draws",
    "judgement_items",
    "key_line_items",
    "key_line_choices",
    "ai_tasks",
    "ai_task_cases",
    "ai_task_variants",
)


def upgrade() -> None:
    op.create_table(
        "corpus_version",
        sa.Column("id", sa.SmallInteger(), nullable=False),
        sa.Column("version", sa.BigInteger(), nullable=False),
        sa.CheckConstraint("id = 1", name=op.f("corpus_version_one_row_check")),
        sa.PrimaryKeyConstraint("id", name=op.f("corpus_version_pkey")),
    )
    op.execute("INSERT INTO corpus_version VALUES (1, 1)")
    # per statement, so a landing of a hundred rows bumps it once per insert.
    # An upsert, since the test fixture's reset deletes the row
    op.execute("""
        CREATE FUNCTION bump_corpus_version() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            INSERT INTO corpus_version VALUES (1, 1)
            ON CONFLICT (id) DO UPDATE SET version = corpus_version.version + 1;
            RETURN NULL;
        END
        $$
    """)
    for table in VERSIONED:
        op.execute(
            f"CREATE TRIGGER corpus_version AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE"
            f" ON {table} FOR EACH STATEMENT EXECUTE FUNCTION bump_corpus_version()"
        )


def downgrade() -> None:
    for table in VERSIONED:
        op.execute(f"DROP TRIGGER corpus_version ON {table}")
    op.execute("DROP FUNCTION bump_corpus_version()")
    op.drop_table("corpus_version")

"""Assign a durable title-based slug to each problem."""

import sqlalchemy as sa
from alembic import op

revision = "30872b60f95a"
down_revision = "f01e2d8acd37"

BACKFILL = """
    DO $$
    DECLARE pending record;
    BEGIN
        FOR pending IN SELECT id, title FROM problems WHERE slug IS NULL ORDER BY id LOOP
            UPDATE problems SET slug = next_problem_slug(pending.title)
            WHERE id = pending.id AND slug IS NULL;
        END LOOP;
    END
    $$
"""


def upgrade() -> None:
    op.add_column("problems", sa.Column("slug", sa.Text(), nullable=True))
    op.create_unique_constraint(op.f("problems_slug_key"), "problems", ["slug"])
    op.create_check_constraint(
        op.f("problems_slug_spelled_check"), "problems", "slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'"
    )
    op.execute("""
        CREATE FUNCTION next_problem_slug(title text) RETURNS text LANGUAGE plpgsql AS $$
        DECLARE
            stem text := coalesce(nullif(rtrim(left(trim(both '-' from regexp_replace(
                lower(title COLLATE "C"), '[^a-z0-9]+', '-', 'g')), 100), '-'), ''), 'problem');
            candidate text := stem;
            suffix integer := 1;
        BEGIN
            WHILE EXISTS (SELECT 1 FROM problems WHERE slug = candidate) LOOP
                suffix := suffix + 1;
                candidate := stem || '-' || suffix;
            END LOOP;
            RETURN candidate;
        END
        $$
    """)
    op.execute(BACKFILL)
    op.alter_column("problems", "slug", nullable=False)
    op.execute("""
        CREATE FUNCTION lock_problem_writes() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            -- Corpus writes already serialize on this row. Take that same lock before
            -- changing problem rows so concurrent inserts cannot choose the same slug.
            INSERT INTO corpus_version VALUES (1, 0) ON CONFLICT (id) DO NOTHING;
            PERFORM 1 FROM corpus_version WHERE id = 1 FOR UPDATE;
            RETURN NULL;
        END
        $$
    """)
    op.execute("""
        CREATE TRIGGER lock_problem_writes BEFORE INSERT OR UPDATE OR DELETE ON problems
        FOR EACH STATEMENT EXECUTE FUNCTION lock_problem_writes()
    """)
    op.execute("""
        CREATE FUNCTION assign_problem_slug() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF TG_OP = 'UPDATE' THEN
                IF NEW.slug IS DISTINCT FROM OLD.slug THEN
                    RAISE EXCEPTION 'a stored problem slug cannot be changed'
                        USING ERRCODE = '23514';
                END IF;
                RETURN NEW;
            END IF;

            -- A copied slug stays the same wherever it is still available.
            IF NEW.slug IS NULL OR EXISTS (
                SELECT 1 FROM problems WHERE slug = NEW.slug AND id <> NEW.id
            ) THEN
                NEW.slug := next_problem_slug(NEW.title);
            END IF;
            RETURN NEW;
        END
        $$
    """)
    op.execute("""
        CREATE TRIGGER assign_problem_slug BEFORE INSERT OR UPDATE OF slug ON problems
        FOR EACH ROW EXECUTE FUNCTION assign_problem_slug()
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER assign_problem_slug ON problems")
    op.execute("DROP TRIGGER lock_problem_writes ON problems")
    op.execute("DROP FUNCTION assign_problem_slug()")
    op.execute("DROP FUNCTION lock_problem_writes()")
    op.execute("DROP FUNCTION next_problem_slug(text)")
    op.drop_column("problems", "slug")

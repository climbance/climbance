"""Each part of a lab under an id of its own, in one table for every kind."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "6d2e8b41f7a9"
down_revision = "f3b8d06a4c19"

KIND = postgresql.ENUM("input", "worker", name="part_kind", create_type=False)
# each after the tables that refer to it
HELD = (
    "lab_deliveries", "lab_values", "lab_model_calls", "lab_operations", "lab_requests",
    "lab_revision_connections", "lab_revision_workers", "lab_revisions",
    "lab_connections", "lab_inputs", "lab_workers", "labs",
)  # fmt: skip
# a table of parts, the table that owns them, and the column naming the owner
PARTS = (("lab_parts", "labs", "lab_id"), ("lab_revision_parts", "lab_revisions", "revision_id"))


def _keyed(table: str, name: str, columns: list[str], parts: str) -> None:
    op.create_foreign_key(name, table, parts, columns, [columns[0], "id"])


def upgrade() -> None:
    # every lab was a developer's, so none is carried. The calls stay in the
    # call log, which holds what they cost
    op.execute("SET LOCAL climb.erasing = 'on'")
    for table in HELD:
        op.execute(f"DELETE FROM {table}")
    op.execute("SET LOCAL climb.erasing = 'off'")
    # the deferred keys are checked before a table they are on can change
    op.execute("SET CONSTRAINTS ALL IMMEDIATE")

    KIND.create(op.get_bind())
    for table, owner, key in PARTS:
        op.create_table(
            table,
            sa.Column(key, sa.Text(), primary_key=True),
            sa.Column("id", sa.Text(), primary_key=True),
            sa.Column("kind", KIND, nullable=False),
            sa.Column("name", sa.Text(), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint([key], [f"{owner}.id"], name=f"{table}_{key}_fkey"),
        )
    op.create_unique_constraint("lab_parts_lab_id_name_key", "lab_parts", ["lab_id", "name"])
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON lab_revision_parts"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )
    for table, key, parts in (
        ("lab_workers", "lab_id", "lab_parts"),
        ("lab_inputs", "lab_id", "lab_parts"),
        ("lab_revision_workers", "revision_id", "lab_revision_parts"),
    ):
        # the keys that refer to the column follow its new name
        op.alter_column(table, "name", new_column_name="id")
        op.drop_column(table, "position")
        op.drop_constraint(f"{table}_{key}_fkey", table, type_="foreignkey")
        _keyed(table, f"{table}_{key}_fkey", [key, "id"], parts)
    _keyed("lab_connections", "lab_connections_source_fkey", ["lab_id", "source"], "lab_parts")
    _keyed(
        "lab_revision_connections",
        "lab_revision_connections_source_fkey",
        ["revision_id", "source"],
        "lab_revision_parts",
    )
    op.drop_column("lab_revisions", "inputs")
    op.alter_column("lab_values", "name", new_column_name="part_id")


def downgrade() -> None:
    raise NotImplementedError("the earlier labs were deleted")

"""A user's labs, and the history kept by lab."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "a41f7c20be95"
down_revision = "5c0e9a7d3b61"

OLD, NEW = "lab_connections", "lab_revision_connections"
KIND = postgresql.ENUM("text", "json", name="input_kind", create_type=False)
WORKER = ["lab_workers.lab_id", "lab_workers.name"]


def _renamed(old: str, new: str) -> None:
    op.rename_table(old, new)
    for suffix in ("pkey", "revision_id_fkey"):
        op.execute(f"ALTER TABLE {new} RENAME CONSTRAINT {old}_{suffix} TO {new}_{suffix}")


# no request was recorded outside a developer's database, so no row is carried
def _owned(old: str, new: str, owner: str) -> None:
    for table, key in (("lab_revisions", "revision"), ("lab_requests", "client_id")):
        op.drop_column(table, old)
        op.add_column(table, sa.Column(new, sa.Text(), nullable=False))
        op.create_foreign_key(
            f"{table}_{new}_fkey", table, owner.split(".")[0], [new], [owner.split(".")[1]]
        )
        op.create_unique_constraint(f"{table}_{new}_{key}_key", table, [new, key])


def upgrade() -> None:
    _renamed(OLD, NEW)
    KIND.create(op.get_bind())
    op.create_table(
        "labs",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("output", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="labs_user_id_fkey"),
    )
    op.create_index("labs_user_id_idx", "labs", ["user_id"])
    for table, columns in (
        ("lab_workers", [sa.Column("code", sa.Text(), nullable=False)]),
        (
            "lab_inputs",
            [
                sa.Column("text", sa.Text(), nullable=False),
                sa.Column("kind", KIND, nullable=False),
            ],
        ),
    ):
        op.create_table(
            table,
            sa.Column("lab_id", sa.Text(), primary_key=True),
            sa.Column("name", sa.Text(), primary_key=True),
            sa.Column("position", sa.Integer(), nullable=False),
            *columns,
            sa.Column("version", sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(["lab_id"], ["labs.id"], name=f"{table}_lab_id_fkey"),
            sa.CheckConstraint("version > 0", name=op.f(f"{table}_version_counted_check")),
        )
    op.create_foreign_key(
        "labs_output_fkey", "labs", "lab_workers", ["id", "output"], ["lab_id", "name"],
        deferrable=True, initially="DEFERRED",
    )  # fmt: skip
    op.create_table(
        "lab_connections",
        sa.Column("lab_id", sa.Text(), primary_key=True),
        sa.Column("worker", sa.Text(), primary_key=True),
        sa.Column("input", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(["lab_id", "worker"], WORKER, name="lab_connections_lab_id_fkey"),
    )
    _owned("user_id", "lab_id", "labs.id")


def downgrade() -> None:
    _owned("lab_id", "user_id", "users.id")
    op.drop_constraint("labs_output_fkey", "labs", type_="foreignkey")
    for table in ("lab_connections", "lab_inputs", "lab_workers", "labs"):
        op.drop_table(table)
    KIND.drop(op.get_bind())
    _renamed(NEW, OLD)

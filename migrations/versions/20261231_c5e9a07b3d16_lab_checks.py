"""The checks of a lab's system, and whether a call's provider failed."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "c5e9a07b3d16"
down_revision = "f1b8d36c4e72"

KINDS = {
    "check_state": ("running", "passed", "failed", "no_verdict"),
    "check_stopped": (
        "provider",
        "credits",
        "no_models",
        "sandbox",
        "server",
        "cancelled",
        "edited",
    ),
    "case_failure": ("request", "no_answer", "too_long"),
}


def _kind(name: str) -> postgresql.ENUM:
    return postgresql.ENUM(*KINDS[name], name=name, create_type=False)


def upgrade() -> None:
    op.add_column("lab_model_calls", sa.Column("provider_failed", sa.Boolean()))
    op.create_check_constraint(
        op.f("lab_model_calls_fault_where_failed_check"),
        "lab_model_calls",
        "provider_failed IS NULL OR state = 'failed'",
    )
    # as it was, with the new column among those a call is completed with
    op.execute(
        """
        CREATE OR REPLACE FUNCTION refuse_change_to_finished_lab_call()
        RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF OLD.state = 'waiting'
                AND to_jsonb(NEW) - ARRAY['state', 'error', 'provider_failed']
                    = to_jsonb(OLD) - ARRAY['state', 'error', 'provider_failed']
            THEN
                RETURN NEW;
            END IF;
            RAISE EXCEPTION '% is completed once: % refused', TG_TABLE_NAME, TG_OP;
        END
        $$
        """
    )
    for name in KINDS:
        _kind(name).create(op.get_bind())
    op.create_table(
        "lab_checks",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("appended", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lab_id", sa.Text(), nullable=False),
        sa.Column("client_id", sa.Text(), nullable=False),
        sa.Column("revision_id", sa.Text(), nullable=False),
        sa.Column("state", _kind("check_state"), nullable=False),
        sa.Column("stopped", _kind("check_stopped")),
        sa.Column("started", sa.Double(), nullable=False),
        sa.Column("ended", sa.Double()),
        sa.Column("requirements", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("large_model_at", sa.Integer()),
        sa.Column("large_model_cases", sa.Integer()),
        sa.ForeignKeyConstraint(["lab_id"], ["labs.id"], name="lab_checks_lab_id_fkey"),
        sa.ForeignKeyConstraint(
            ["revision_id"], ["lab_revisions.id"], name="lab_checks_revision_id_fkey"
        ),
        sa.UniqueConstraint("appended", name="lab_checks_appended_key"),
        sa.UniqueConstraint("lab_id", "client_id", name="lab_checks_lab_id_client_id_key"),
        sa.CheckConstraint("client_id <> ''", name=op.f("lab_checks_client_named_check")),
        sa.CheckConstraint(
            "(ended IS NULL) = (state = 'running')",
            name=op.f("lab_checks_ended_unless_running_check"),
        ),
        sa.CheckConstraint(
            "(stopped IS NOT NULL) = (state = 'no_verdict')",
            name=op.f("lab_checks_stopped_or_judged_check"),
        ),
        sa.CheckConstraint("ended >= started", name=op.f("lab_checks_time_counted_check")),
        sa.CheckConstraint(
            "(large_model_at IS NULL) = (large_model_cases IS NULL)",
            name=op.f("lab_checks_limit_whole_check"),
        ),
    )
    op.create_index("lab_checks_revision_id_idx", "lab_checks", ["revision_id"])
    op.create_index(
        "lab_checks_one_running_idx",
        "lab_checks",
        ["lab_id"],
        unique=True,
        postgresql_where=sa.text("state = 'running'"),
    )
    op.create_table(
        "lab_check_cases",
        sa.Column("check_id", sa.Text(), primary_key=True),
        sa.Column("position", sa.Integer(), primary_key=True),
        sa.Column("request_id", sa.Text(), nullable=False),
        sa.Column("expected", postgresql.JSON(), nullable=False),
        sa.Column("missed", postgresql.ARRAY(sa.Integer()), nullable=False),
        sa.Column("failure", _kind("case_failure")),
        sa.Column("called_large", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["check_id"], ["lab_checks.id"], name="lab_check_cases_check_id_fkey"
        ),
        sa.ForeignKeyConstraint(
            ["request_id"], ["lab_requests.id"], name="lab_check_cases_request_id_fkey"
        ),
        sa.UniqueConstraint("request_id", name="lab_check_cases_request_id_key"),
    )
    op.execute(
        "CREATE TRIGGER completed_once BEFORE UPDATE OR DELETE ON lab_checks"
        " FOR EACH ROW EXECUTE FUNCTION refuse_change_once_ended()"
    )
    op.execute(
        "CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON lab_check_cases"
        " FOR EACH STATEMENT EXECUTE FUNCTION refuse_rewrite()"
    )


def downgrade() -> None:
    raise NotImplementedError("the earlier tables held no check")

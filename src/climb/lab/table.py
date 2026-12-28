"""A user's labs, edited in place, and each lab's history, which no later
write changes: `docs/architecture/api/lab.md`."""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Double,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Table,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSON

from climb.schema.lab import (
    CallState,
    CaseFailure,
    CheckState,
    CheckStopped,
    InputKind,
    OperationState,
    PartKind,
    RequestState,
    Tier,
)
from climb.storage import appended_column, enumerated, metadata, timestamp

labs = Table(
    "labs",
    metadata,
    Column("id", Text, primary_key=True),
    Column("created_at", timestamp(), nullable=False),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    # no foreign key: a lab outlives a scenario the engine drops
    Column("scenario", Text, nullable=False),
    # minted by the page. None on a lab a first visit created
    Column("client_id", Text),
    # none where no worker gives the answer
    Column("output", Text),
    # simulated seconds
    Column("clock", Double, nullable=False, server_default="0"),
    # null until a page places the lab, as a part's `x` and `y` are
    Column("answer_x", Integer),
    Column("answer_y", Integer),
    CheckConstraint("(answer_x IS NULL) = (answer_y IS NULL)", name="answer_placed_whole"),
    UniqueConstraint("user_id", "client_id"),
    # deferred: a lab is stored before its workers
    ForeignKeyConstraint(
        ["id", "output"],
        ["lab_workers.lab_id", "lab_workers.id"],
        name="labs_output_fkey",
        use_alter=True,
        deferrable=True,
        initially="DEFERRED",
    ),
)

# labs name a challenge without a key, since the open lab has no row
lab_challenges = Table(
    "lab_challenges",
    metadata,
    # the slug of its folder
    Column("id", Text, primary_key=True),
    Column("title", Text, nullable=False),
    Column("description", Text, nullable=False),
    Column("goal", Text, nullable=False),
    Column("requirements", ARRAY(Text), nullable=False),
    # JSON, where JSONB loses the order of the functions and a sample's fields
    Column("system", JSON, nullable=False),
    Column("inputs", JSON, nullable=False),
    Column("worker_inputs", JSON, nullable=False),
    Column("scoring", JSON(none_as_null=True)),
    Column("draft", Boolean, nullable=False),
    Column("position", Integer, nullable=False),
    Column("retired", Boolean, nullable=False),
)

# an id is unique in its lab alone, since a page can mint one
lab_parts = Table(
    "lab_parts",
    metadata,
    Column("lab_id", Text, ForeignKey("labs.id"), primary_key=True),
    Column("id", Text, primary_key=True),
    Column("kind", enumerated(PartKind), nullable=False),
    Column("name", Text, nullable=False),
    Column("position", Integer, nullable=False),
    Column("x", Integer),
    Column("y", Integer),
    # taken off the canvas, and kept for an undo
    Column("removed", Boolean, nullable=False, server_default="false"),
    CheckConstraint("(x IS NULL) = (y IS NULL)", name="placed_whole"),
)
Index(
    "lab_parts_name_idx",
    lab_parts.c.lab_id,
    lab_parts.c.name,
    unique=True,
    postgresql_where=text("NOT removed"),
)

# each code the worker had applied, numbered from 1 for each worker. The code it
# had before is the revision it had before
lab_worker_revisions = Table(
    "lab_worker_revisions",
    metadata,
    Column("lab_id", Text, primary_key=True),
    Column("worker", Text, primary_key=True),
    Column("revision", Integer, primary_key=True, autoincrement=False),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("code", Text, nullable=False),
    # on a copy's first revision: the worker's revision it was made from
    Column("copied_from", Text),
    Column("copied_revision", Integer),
    ForeignKeyConstraint(["lab_id", "worker"], ["lab_parts.lab_id", "lab_parts.id"]),
    ForeignKeyConstraint(
        ["lab_id", "copied_from", "copied_revision"],
        [
            "lab_worker_revisions.lab_id",
            "lab_worker_revisions.worker",
            "lab_worker_revisions.revision",
        ],
        name="lab_worker_revisions_copied_from_fkey",
    ),
    CheckConstraint("revision > 0", name="revision_counted"),
    CheckConstraint("(copied_from IS NULL) = (copied_revision IS NULL)", name="copied_whole"),
)

# the parameters of the code. No connection refers to one: the code can lose a
# parameter that a connection ends at
lab_worker_revision_inputs = Table(
    "lab_worker_revision_inputs",
    metadata,
    Column("lab_id", Text, primary_key=True),
    Column("worker", Text, primary_key=True),
    Column("worker_revision", Integer, primary_key=True, autoincrement=False),
    Column("name", Text, primary_key=True),
    Column("position", Integer, nullable=False),
    Column("optional", Boolean, nullable=False),
    ForeignKeyConstraint(
        ["lab_id", "worker", "worker_revision"],
        [
            "lab_worker_revisions.lab_id",
            "lab_worker_revisions.worker",
            "lab_worker_revisions.revision",
        ],
    ),
)

lab_workers = Table(
    "lab_workers",
    metadata,
    Column("lab_id", Text, primary_key=True),
    Column("id", Text, primary_key=True),
    # what a request runs, where `draft` is the code as typed
    Column("worker_revision", Integer, nullable=False),
    Column("draft", Text, nullable=False),
    Column("draft_version", Integer, nullable=False),
    ForeignKeyConstraint(["lab_id", "id"], ["lab_parts.lab_id", "lab_parts.id"]),
    ForeignKeyConstraint(
        ["lab_id", "id", "worker_revision"],
        [
            "lab_worker_revisions.lab_id",
            "lab_worker_revisions.worker",
            "lab_worker_revisions.revision",
        ],
        name="lab_workers_worker_revision_fkey",
    ),
    CheckConstraint("draft_version > 0", name="draft_version_counted"),
)

lab_inputs = Table(
    "lab_inputs",
    metadata,
    Column("lab_id", Text, primary_key=True),
    Column("id", Text, primary_key=True),
    Column("text", Text, nullable=False),
    Column("kind", enumerated(InputKind), nullable=False),
    Column("version", Integer, nullable=False),
    ForeignKeyConstraint(["lab_id", "id"], ["lab_parts.lab_id", "lab_parts.id"]),
    CheckConstraint("version > 0", name="version_counted"),
)

lab_connections = Table(
    "lab_connections",
    metadata,
    Column("lab_id", Text, primary_key=True),
    Column("worker", Text, primary_key=True),
    Column("input", Text, primary_key=True),
    Column("position", Integer, nullable=False),
    Column("source", Text, nullable=False),
    ForeignKeyConstraint(["lab_id", "worker"], ["lab_workers.lab_id", "lab_workers.id"]),
    # named: the convention names a key by its first column, as the one above
    ForeignKeyConstraint(
        ["lab_id", "source"],
        ["lab_parts.lab_id", "lab_parts.id"],
        name="lab_connections_source_fkey",
    ),
)

lab_revisions = Table(
    "lab_revisions",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("lab_id", Text, ForeignKey("labs.id"), nullable=False),
    Column("revision", Text, nullable=False),
    Column("output", Text),
    UniqueConstraint("lab_id", "revision"),
    # for the key of `lab_revision_workers`
    UniqueConstraint("id", "lab_id"),
    # deferred: a revision is stored before the workers it names
    ForeignKeyConstraint(
        ["id", "output"],
        ["lab_revision_workers.revision_id", "lab_revision_workers.id"],
        name="lab_revisions_output_fkey",
        use_alter=True,
        deferrable=True,
        initially="DEFERRED",
    ),
)

lab_revision_parts = Table(
    "lab_revision_parts",
    metadata,
    Column("revision_id", Text, ForeignKey("lab_revisions.id"), primary_key=True),
    Column("id", Text, primary_key=True),
    Column("kind", enumerated(PartKind), nullable=False),
    Column("name", Text, nullable=False),
    Column("position", Integer, nullable=False),
)

lab_revision_workers = Table(
    "lab_revision_workers",
    metadata,
    Column("revision_id", Text, primary_key=True),
    Column("id", Text, primary_key=True),
    # the revision's own lab, which the key of the worker's revision needs
    Column("lab_id", Text, nullable=False),
    Column("worker_revision", Integer, nullable=False),
    ForeignKeyConstraint(
        ["revision_id", "id"], ["lab_revision_parts.revision_id", "lab_revision_parts.id"]
    ),
    ForeignKeyConstraint(
        ["revision_id", "lab_id"],
        ["lab_revisions.id", "lab_revisions.lab_id"],
        name="lab_revision_workers_lab_id_fkey",
    ),
    ForeignKeyConstraint(
        ["lab_id", "id", "worker_revision"],
        [
            "lab_worker_revisions.lab_id",
            "lab_worker_revisions.worker",
            "lab_worker_revisions.revision",
        ],
        name="lab_revision_workers_worker_revision_fkey",
    ),
)

lab_revision_connections = Table(
    "lab_revision_connections",
    metadata,
    Column("revision_id", Text, primary_key=True),
    Column("worker", Text, primary_key=True),
    Column("input", Text, primary_key=True),
    Column("position", Integer, nullable=False),
    Column("source", Text, nullable=False),
    ForeignKeyConstraint(
        ["revision_id", "worker"],
        ["lab_revision_workers.revision_id", "lab_revision_workers.id"],
    ),
    ForeignKeyConstraint(
        ["revision_id", "source"],
        ["lab_revision_parts.revision_id", "lab_revision_parts.id"],
        name="lab_revision_connections_source_fkey",
    ),
)

# this and `lab_operations` are written as they begin and completed once: the
# trigger `completed_once` refuses a change to a row that has ended
lab_requests = Table(
    "lab_requests",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("lab_id", Text, ForeignKey("labs.id"), nullable=False),
    Column("client_id", Text, nullable=False),
    Column("revision_id", Text, ForeignKey("lab_revisions.id"), nullable=False, index=True),
    Column("state", enumerated(RequestState), nullable=False),
    Column("started", Double, nullable=False),
    Column("ended", Double),
    UniqueConstraint("lab_id", "client_id"),
    CheckConstraint("client_id <> ''", name="client_named"),
    CheckConstraint("(ended IS NULL) = (state = 'running')", name="ended_unless_running"),
    CheckConstraint("ended >= started", name="time_counted"),
)
Index(
    "lab_requests_one_running_idx",
    lab_requests.c.lab_id,
    unique=True,
    postgresql_where=text("state = 'running'"),
)

# the revision is the operation's own: a worker edited while a request runs
# leaves the request with two
lab_operations = Table(
    "lab_operations",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("request_id", Text, ForeignKey("lab_requests.id"), nullable=False, index=True),
    Column("revision_id", Text, nullable=False),
    Column("worker", Text, nullable=False),
    Column("state", enumerated(OperationState), nullable=False),
    Column("started", Double),
    Column("ended", Double),
    Column("error", Text),
    ForeignKeyConstraint(
        ["revision_id", "worker"],
        ["lab_revision_workers.revision_id", "lab_revision_workers.id"],
    ),
    CheckConstraint(
        "(ended IS NULL) = (state IN ('receiving', 'working'))", name="ended_unless_open"
    ),
    CheckConstraint(
        "started IS NOT NULL OR state NOT IN ('working', 'finished', 'failed')",
        name="started_to_work",
    ),
    CheckConstraint("(error IS NOT NULL) = (state = 'failed')", name="error_where_failed"),
    CheckConstraint("ended >= started", name="time_counted"),
)

lab_values = Table(
    "lab_values",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("request_id", Text, ForeignKey("lab_requests.id"), nullable=False, index=True),
    Column("operation_id", Text, ForeignKey("lab_operations.id"), unique=True),
    # the input it was given by, in the request's revision
    Column("part_id", Text),
    # JSON, where JSONB reorders an object's fields and refuses a null
    # character. A worker's None is a JSON null
    Column("value", JSON(none_as_null=False), nullable=False),
    Column("cut_from", Integer),
    CheckConstraint("(operation_id IS NULL) <> (part_id IS NULL)", name="given_or_returned"),
)

lab_deliveries = Table(
    "lab_deliveries",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("value_id", Text, ForeignKey("lab_values.id"), nullable=False, index=True),
    Column("operation_id", Text, ForeignKey("lab_operations.id")),
    Column("input", Text),
    Column("sent", Double, nullable=False),
    Column("arrives", Double, nullable=False),
    UniqueConstraint("operation_id", "input"),
    CheckConstraint("(operation_id IS NULL) = (input IS NULL)", name="to_an_input_or_the_answer"),
    CheckConstraint("arrives >= sent", name="time_counted"),
)

# written as the call is sent and completed once: the trigger `completed_once`
# refuses a change to any other field, and to a row that is not waiting
lab_model_calls = Table(
    "lab_model_calls",
    metadata,
    Column("call_id", Text, ForeignKey("calls.id"), primary_key=True),
    appended_column(),
    Column("operation_id", Text, ForeignKey("lab_operations.id"), nullable=False, index=True),
    Column("tier", enumerated(Tier), nullable=False),
    Column("sent", Double, nullable=False),
    Column("due", Double, nullable=False),
    Column("state", enumerated(CallState), nullable=False),
    Column("error", Text),
    Column("provider_failed", Boolean),
    # true for any JSON, or a schema, and null for text
    Column("expects", JSON(none_as_null=True)),
    CheckConstraint("(error IS NOT NULL) = (state = 'failed')", name="error_where_failed"),
    CheckConstraint("provider_failed IS NULL OR state = 'failed'", name="fault_where_failed"),
    CheckConstraint("due >= sent", name="time_counted"),
)

# completed once, as `lab_requests` is
lab_checks = Table(
    "lab_checks",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("lab_id", Text, ForeignKey("labs.id"), nullable=False),
    Column("client_id", Text, nullable=False),
    Column("revision_id", Text, ForeignKey("lab_revisions.id"), nullable=False, index=True),
    Column("state", enumerated(CheckState), nullable=False),
    Column("stopped", enumerated(CheckStopped)),
    Column("started", Double, nullable=False),
    Column("ended", Double),
    Column("requirements", ARRAY(Text), nullable=False),
    Column("large_model_at", Integer),
    Column("large_model_cases", Integer),
    UniqueConstraint("lab_id", "client_id"),
    CheckConstraint("client_id <> ''", name="client_named"),
    CheckConstraint("(ended IS NULL) = (state = 'running')", name="ended_unless_running"),
    CheckConstraint("(stopped IS NOT NULL) = (state = 'no_verdict')", name="stopped_or_judged"),
    CheckConstraint("ended >= started", name="time_counted"),
    CheckConstraint("(large_model_at IS NULL) = (large_model_cases IS NULL)", name="limit_whole"),
)
Index(
    "lab_checks_one_running_idx",
    lab_checks.c.lab_id,
    unique=True,
    postgresql_where=text("state = 'running'"),
)

lab_check_cases = Table(
    "lab_check_cases",
    metadata,
    Column("check_id", Text, ForeignKey("lab_checks.id"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("request_id", Text, ForeignKey("lab_requests.id"), nullable=False, unique=True),
    # None where null is expected, a JSON null
    Column("expected", JSON(none_as_null=False), nullable=False),
    Column("missed", ARRAY(Integer), nullable=False),
    Column("quotes", JSON, nullable=False, server_default="{}"),
    Column("failure", enumerated(CaseFailure)),
    Column("called_large", Boolean, nullable=False),
)

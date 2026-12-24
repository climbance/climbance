"""A user's labs, edited in place, and each lab's history,
append-only: `docs/architecture/api/lab.md`."""

from sqlalchemy import (
    CheckConstraint,
    Column,
    Double,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSON

from climb.schema.lab import InputKind
from climb.storage import appended_column, enumerated, metadata, timestamp

labs = Table(
    "labs",
    metadata,
    Column("id", Text, primary_key=True),
    Column("created_at", timestamp(), nullable=False),
    Column("user_id", Text, ForeignKey("users.id"), nullable=False, index=True),
    Column("output", Text, nullable=False),
    # deferred: a lab is stored before its workers
    ForeignKeyConstraint(
        ["id", "output"],
        ["lab_workers.lab_id", "lab_workers.name"],
        name="labs_output_fkey",
        use_alter=True,
        deferrable=True,
        initially="DEFERRED",
    ),
)

lab_workers = Table(
    "lab_workers",
    metadata,
    Column("lab_id", Text, ForeignKey("labs.id"), primary_key=True),
    Column("name", Text, primary_key=True),
    Column("position", Integer, nullable=False),
    Column("code", Text, nullable=False),
    Column("version", Integer, nullable=False),
    CheckConstraint("version > 0", name="version_counted"),
)

lab_inputs = Table(
    "lab_inputs",
    metadata,
    Column("lab_id", Text, ForeignKey("labs.id"), primary_key=True),
    Column("name", Text, primary_key=True),
    Column("position", Integer, nullable=False),
    Column("text", Text, nullable=False),
    Column("kind", enumerated(InputKind), nullable=False),
    Column("version", Integer, nullable=False),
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
    ForeignKeyConstraint(["lab_id", "worker"], ["lab_workers.lab_id", "lab_workers.name"]),
)

lab_revisions = Table(
    "lab_revisions",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("lab_id", Text, ForeignKey("labs.id"), nullable=False),
    Column("revision", Text, nullable=False),
    Column("inputs", ARRAY(Text), nullable=False),
    Column("output", Text, nullable=False),
    UniqueConstraint("lab_id", "revision"),
    # deferred: a revision is stored before the workers it names
    ForeignKeyConstraint(
        ["id", "output"],
        ["lab_revision_workers.revision_id", "lab_revision_workers.name"],
        name="lab_revisions_output_fkey",
        use_alter=True,
        deferrable=True,
        initially="DEFERRED",
    ),
)

lab_revision_workers = Table(
    "lab_revision_workers",
    metadata,
    Column("revision_id", Text, ForeignKey("lab_revisions.id"), primary_key=True),
    Column("name", Text, primary_key=True),
    Column("position", Integer, nullable=False),
    Column("code", Text, nullable=False),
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
        ["lab_revision_workers.revision_id", "lab_revision_workers.name"],
    ),
)

# JSON, where JSONB reorders an object's fields and refuses a null character
lab_requests = Table(
    "lab_requests",
    metadata,
    Column("id", Text, primary_key=True),
    appended_column(),
    Column("created_at", timestamp(), nullable=False),
    Column("lab_id", Text, ForeignKey("labs.id"), nullable=False),
    Column("client_id", Text, nullable=False),
    Column("revision_id", Text, ForeignKey("lab_revisions.id"), nullable=False, index=True),
    Column("inputs", JSON, nullable=False),
    UniqueConstraint("lab_id", "client_id"),
    CheckConstraint("client_id <> ''", name="client_named"),
)

# the revision is the operation's own: a worker edited while a request runs
# leaves the request with two
lab_operations = Table(
    "lab_operations",
    metadata,
    Column("request_id", Text, ForeignKey("lab_requests.id"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("revision_id", Text, nullable=False),
    Column("worker", Text, nullable=False),
    # a JSON null is a worker's None, and an SQL null a worker that failed
    Column("output", JSON(none_as_null=False)),
    Column("cut_from", Integer),
    Column("error", Text),
    Column("simulated_seconds", Double),
    ForeignKeyConstraint(
        ["revision_id", "worker"],
        ["lab_revision_workers.revision_id", "lab_revision_workers.name"],
    ),
    CheckConstraint("(output IS NULL) <> (error IS NULL)", name="answered_or_failed"),
    CheckConstraint("cut_from IS NULL OR output IS NOT NULL", name="only_an_output_is_cut"),
    CheckConstraint("simulated_seconds >= 0", name="time_counted"),
)

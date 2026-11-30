"""The corpus views every user's ladders share, refreshed once the corpus
version moved: `api/README.md`, Corpus reads."""

from sqlalchemy import (
    Column,
    Connection,
    DateTime,
    Double,
    MetaData,
    Table,
    Text,
    func,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, insert

from climb.problems.table import corpus_view_builds
from climb.schema.rating import BANDS
from climb.storage import Database, corpus_version, version_of

# apart from `metadata`: the migrations create these, and Alembic would
# otherwise read them as tables
_views = MetaData()

served_problems = Table(
    "served_problems",
    _views,
    Column("id", Text, primary_key=True),
    Column("target_template_id", Text),
    Column("target_technique", Text),
    Column("difficulty", Text),
    Column("score", Double),
    Column("deviation", Double),  # the standing rating's, beside its score
    # the canonicals' standing claims, without the codes each is a kind of
    Column("codes", ARRAY(Text), nullable=False),
)

# `served_problems`' fold over the retired problems, which a log may still name
retired_problems = Table(
    "retired_problems",
    _views,
    Column("id", Text, primary_key=True),
    Column("score", Double),
    Column("deviation", Double),
    Column("codes", ARRAY(Text), nullable=False),
)

template_problems = Table(
    "template_problems",
    _views,
    Column("template_id", Text, primary_key=True),
    Column("problem_id", Text, primary_key=True),
    # when a writer first matched the template on one of the problem's solutions
    Column("matched_at", DateTime(timezone=True), nullable=False),
)

# one row per served problem and code, which a card's fill reads by code
served_problem_codes = Table(
    "served_problem_codes",
    _views,
    Column("code", Text, primary_key=True),
    Column("problem_id", Text, primary_key=True),
    Column("difficulty", Text),
    Column("score", Double),
)

# the label a problem is served with: its standing score's band, else the
# generator's. Built from `BANDS`, so the bands stay in code
LABEL = (
    "CASE WHEN sp.score IS NULL THEN sp.difficulty::text "
    + " ".join(
        f"WHEN sp.score >= {low} THEN '{label.value}'"
        for low, label in reversed(BANDS)
        if low != float("-inf")
    )
    + f" ELSE '{BANDS[0][1].value}' END"
)

# in build order: `served_problem_codes` reads `served_problems`
VIEWS = (
    served_problems.name,
    retired_problems.name,
    template_problems.name,
    served_problem_codes.name,
)
# any constant no other lock takes
LOCK = 0x636F72707573


def refreshed(root: Database) -> None:
    """Refreshes each view built before the corpus version moved. Under the
    lock, so two requests seeing the same move refresh it once."""
    with root.connect() as conn:
        if _fresh(conn):
            return
    with root.begin() as conn:
        conn.execute(select(func.pg_advisory_xact_lock(LOCK)))
        # again under the lock: the request it waited on may have refreshed them
        version = version_of(conn)
        for view in _stale(conn, version):
            # concurrently: a read meanwhile gets the last build
            conn.execute(text(f"REFRESH MATERIALIZED VIEW CONCURRENTLY {view}"))
            built = insert(corpus_view_builds).values(view=view, version=version)
            conn.execute(
                built.on_conflict_do_update(index_elements=["view"], set_={"version": version})
            )


def served_codes(root: Database) -> set[str]:
    """Every code a served problem's standing claims name, without the codes
    each is a kind of."""
    refreshed(root)
    with root.connect() as conn:
        return set(conn.execute(select(served_problem_codes.c.code).distinct()).scalars())


def _fresh(conn: Connection) -> bool:
    # one query where `_stale` sends two: most reads find every view fresh
    current = func.coalesce(select(corpus_version.c.version).scalar_subquery(), 0)
    built = select(func.count()).where(
        corpus_view_builds.c.view.in_(VIEWS), corpus_view_builds.c.version == current
    )
    return conn.execute(built).scalar() == len(VIEWS)


def _stale(conn: Connection, version: int) -> list[str]:
    built = {row.view: row.version for row in conn.execute(select(corpus_view_builds))}
    return [view for view in VIEWS if built.get(view) != version]


__all__ = [
    "VIEWS",
    "refreshed",
    "retired_problems",
    "served_codes",
    "served_problem_codes",
    "served_problems",
    "template_problems",
]

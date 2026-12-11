"""The problems listing filtered, counted, ordered and paged in SQL over the
corpus views: `api/problems.md`, The listing."""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from functools import cache

from sqlalchemy import text

from climb.problems.views import LABEL, refreshed
from climb.storage import Database
from climb.techniques import codes, with_ancestors

PER_PAGE = 25


class Status(StrEnum):
    """A user's record on a problem: an unaided solve, any attempt, or none."""

    NOT_STARTED = "not-started"
    ATTEMPTED = "attempted"
    SOLVED = "solved"


@dataclass(frozen=True)
class Wanted:
    """The listing's filters. A problem shows where it carries any technique
    picked, at any difficulty picked, in any status picked, and its title
    holds the search; an empty filter passes all."""

    techniques: tuple[str, ...] = ()
    difficulties: tuple[str, ...] = ()
    statuses: tuple[str, ...] = ()
    search: str = ""


@dataclass(frozen=True)
class Record:
    """The user's history the listing reads: each status but not started, by
    problem, and each problem's latest attempt."""

    status: Mapping[str, Status]
    latest: Mapping[str, datetime]


@dataclass(frozen=True)
class Counted:
    # every technique a served problem carries, with how many carry it, and how
    # many of those pass the other filters
    tags: list[tuple[str, int, int]]
    # per difficulty and per status, the problems passing the other filters,
    # and every problem whatever the filters
    difficulties: dict[str, int]
    statuses: dict[str, int]
    shown: int  # the problems passing every filter
    difficulty_totals: dict[str, int]
    status_totals: dict[str, int]


# a served problem's techniques are its codes and every code above them, as
# `lineage` reads them; the pairs below carry the codes above
_FLAGS = f"""
    WITH above AS (
        SELECT * FROM unnest(CAST(:below AS text[]), CAST(:above AS text[])) AS a(code, tag)
    ), tagged AS (
        SELECT problem_id, code AS tag FROM served_problem_codes
        UNION
        SELECT spc.problem_id, above.tag
        FROM served_problem_codes spc JOIN above ON above.code = spc.code
    ), record AS (
        SELECT * FROM unnest(
            CAST(:ids AS text[]), CAST(:statuses_of AS text[]), CAST(:latest AS timestamptz[])
        ) AS r(id, status, latest)
    ), base AS (
        SELECT
            sp.id,
            ({LABEL}) AS label,
            p.title,
            p.slug,
            coalesce(r.status, '{Status.NOT_STARTED}') AS status,
            r.latest
        FROM served_problems sp
        JOIN problems p ON p.id = sp.id
        LEFT JOIN record r ON r.id = sp.id
    ), flags AS (
        SELECT
            b.*,
            (cardinality(CAST(:techniques AS text[])) = 0 OR EXISTS (
                SELECT 1 FROM tagged t
                WHERE t.problem_id = b.id AND t.tag = ANY(CAST(:techniques AS text[]))
            )) AS by_tag,
            (cardinality(CAST(:difficulties AS text[])) = 0
                OR b.label = ANY(CAST(:difficulties AS text[]))) IS TRUE AS by_difficulty,
            (cardinality(CAST(:statuses AS text[])) = 0
                OR b.status = ANY(CAST(:statuses AS text[]))) AS by_status,
            (CAST(:search AS text) = '' OR b.title ILIKE :pattern ESCAPE '\\') AS by_title
        FROM base b
    )
"""

TAGS = text(f"""{_FLAGS}
    SELECT t.tag, count(*) AS total,
        count(*) FILTER (WHERE f.by_difficulty AND f.by_status AND f.by_title) AS counted
    FROM tagged t JOIN flags f ON f.id = t.problem_id
    GROUP BY t.tag
""")

LABELS = text(f"""{_FLAGS}
    SELECT
        label,
        count(*) AS total,
        count(*) FILTER (WHERE by_tag AND by_status AND by_title) AS counted,
        count(*) FILTER (WHERE by_tag AND by_difficulty AND by_status AND by_title) AS shown
    FROM flags
    GROUP BY label
""")

STATUSES = text(f"""{_FLAGS}
    SELECT status, count(*) AS total,
        count(*) FILTER (WHERE by_tag AND by_difficulty AND by_title) AS counted
    FROM flags
    GROUP BY status
""")

# attempted first, the latest attempt first; then never attempted, by id, as
# Python sorts ids under the "C" collation; then solved, the latest first
PAGE = text(f"""{_FLAGS}
    SELECT id FROM flags
    WHERE by_tag AND by_difficulty AND by_status AND by_title
    ORDER BY
        CASE status WHEN '{Status.ATTEMPTED}' THEN 0 WHEN '{Status.NOT_STARTED}' THEN 1 ELSE 2 END,
        latest DESC NULLS LAST,
        id COLLATE "C"
    OFFSET :start LIMIT :count
""")

# a solved problem is offered only where the user asked for solved ones
RANDOM = text(f"""{_FLAGS}
    SELECT id, slug FROM flags
    WHERE by_tag AND by_difficulty AND by_status AND by_title
        AND (cardinality(CAST(:statuses AS text[])) > 0 OR status <> '{Status.SOLVED}')
    ORDER BY random()
    LIMIT 1
""")


@cache
def _above() -> tuple[tuple[str, ...], tuple[str, ...]]:
    pairs = [(one, up) for one in codes() for up in sorted(with_ancestors([one]) - {one})]
    return tuple(one for one, _ in pairs), tuple(up for _, up in pairs)


def _pattern(search: str) -> str:
    escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _bound(wanted: Wanted, record: Record, **more: object) -> dict[str, object]:
    below, above = _above()
    ids = sorted(record.status)
    return {
        "below": list(below),
        "above": list(above),
        "ids": ids,
        "statuses_of": [str(record.status[one]) for one in ids],
        "latest": [record.latest.get(one) for one in ids],
        "techniques": list(wanted.techniques),
        "difficulties": list(wanted.difficulties),
        "statuses": list(wanted.statuses),
        "search": wanted.search.strip(),
        "pattern": _pattern(wanted.search.strip()),
        **more,
    }


def counted(root: Database, wanted: Wanted, record: Record) -> Counted:
    refreshed(root)
    bound = _bound(wanted, record)
    with root.connect() as conn:
        tags = conn.execute(TAGS, bound).all()
        labels = conn.execute(LABELS, bound).all()
        statuses = conn.execute(STATUSES, bound).all()
    return Counted(
        tags=[(tag, total, count) for tag, total, count in tags],
        difficulties={row.label: row.counted for row in labels if row.label is not None},
        statuses={row.status: row.counted for row in statuses},
        shown=sum(row.shown for row in labels),
        difficulty_totals={row.label: row.total for row in labels if row.label is not None},
        status_totals={row.status: row.total for row in statuses},
    )


def page_ids(root: Database, wanted: Wanted, record: Record, start: int, count: int) -> list[str]:
    """The problems passing every filter, in the listing's order."""
    with root.connect() as conn:
        return list(conn.execute(PAGE, _bound(wanted, record, start=start, count=count)).scalars())


def random_pick(root: Database, wanted: Wanted, record: Record) -> tuple[str, str] | None:
    """One problem passing every filter, at random; a solved one only where
    the status filter names solved problems."""
    refreshed(root)
    with root.connect() as conn:
        row = conn.execute(RANDOM, _bound(wanted, record)).one_or_none()
        return (row.id, row.slug) if row else None

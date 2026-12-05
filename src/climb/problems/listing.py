"""The problems listing filtered, counted and paged in SQL over the corpus
views: `api/problems.md`, The listing."""

from collections.abc import Collection, Iterable
from dataclasses import dataclass
from functools import cache

from sqlalchemy import text

from climb.problems.views import LABEL, refreshed
from climb.storage import Database
from climb.techniques import codes, with_ancestors

PER_PAGE = 20


@dataclass(frozen=True)
class Wanted:
    """The listing's two filters. A problem shows where it carries any
    technique picked, at any difficulty picked; an empty filter passes all."""

    techniques: tuple[str, ...] = ()
    difficulties: tuple[str, ...] = ()


@dataclass(frozen=True)
class ProblemProgress:
    total: int
    attempted: int
    solved: int


@dataclass(frozen=True)
class Counted:
    # every technique a served problem carries, with how many carry it, and how
    # many of those pass the difficulty filter
    tags: list[tuple[str, int, int]]
    # per difficulty, the problems passing the technique filter
    difficulties: dict[str, int]
    shown: int  # the problems passing both
    progress: ProblemProgress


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
    ), flags AS (
        SELECT
            sp.id,
            ({LABEL}) AS label,
            (cardinality(CAST(:techniques AS text[])) = 0 OR EXISTS (
                SELECT 1 FROM tagged t
                WHERE t.problem_id = sp.id AND t.tag = ANY(CAST(:techniques AS text[]))
            )) AS by_tag,
            (cardinality(CAST(:difficulties AS text[])) = 0
                OR ({LABEL}) = ANY(CAST(:difficulties AS text[]))) IS TRUE AS by_difficulty
        FROM served_problems sp
    )
"""

TAGS = text(f"""{_FLAGS}
    SELECT t.tag, count(*) AS total, count(*) FILTER (WHERE f.by_difficulty) AS counted
    FROM tagged t JOIN flags f ON f.id = t.problem_id
    GROUP BY t.tag
""")

LABELS = text(f"""{_FLAGS}
    SELECT
        label,
        count(*) FILTER (WHERE by_tag) AS counted,
        count(*) FILTER (WHERE by_tag AND by_difficulty) AS shown,
        count(*) AS total,
        count(*) FILTER (WHERE id = ANY(CAST(:attempted AS text[]))) AS attempted,
        count(*) FILTER (WHERE id = ANY(CAST(:solved AS text[]))) AS solved
    FROM flags
    GROUP BY label
""")

TRIED = text(f"""{_FLAGS}
    SELECT id FROM flags
    WHERE by_tag AND by_difficulty AND id = ANY(CAST(:tried AS text[]))
""")

# `every` ranks a problem never attempted by its id alone, ahead of every
# attempted one, and Python sorts ids as the "C" collation does
UNTRIED = text(f"""{_FLAGS}
    SELECT id FROM flags
    WHERE by_tag AND by_difficulty AND NOT id = ANY(CAST(:tried AS text[]))
    ORDER BY id COLLATE "C"
    OFFSET :start LIMIT :count
""")


@cache
def _above() -> tuple[tuple[str, ...], tuple[str, ...]]:
    pairs = [(one, up) for one in codes() for up in sorted(with_ancestors([one]) - {one})]
    return tuple(one for one, _ in pairs), tuple(up for _, up in pairs)


def _bound(wanted: Wanted, **more: object) -> dict[str, object]:
    below, above = _above()
    return {
        "below": list(below),
        "above": list(above),
        "techniques": list(wanted.techniques),
        "difficulties": list(wanted.difficulties),
        **more,
    }


def counted(
    root: Database, wanted: Wanted, attempted: Collection[str], solved: set[str]
) -> Counted:
    refreshed(root)
    with root.connect() as conn:
        tags = conn.execute(TAGS, _bound(wanted)).all()
        labels = conn.execute(
            LABELS, _bound(wanted, attempted=list(attempted), solved=list(solved))
        ).all()
    return Counted(
        tags=[(tag, total, count) for tag, total, count in tags],
        difficulties={row.label: row.counted for row in labels if row.label is not None},
        shown=sum(row.shown for row in labels),
        progress=ProblemProgress(
            total=sum(row.total for row in labels),
            attempted=sum(row.attempted for row in labels),
            solved=sum(row.solved for row in labels),
        ),
    )


def tried_shown(root: Database, wanted: Wanted, tried: Collection[str]) -> set[str]:
    """The problems among `tried` that pass both filters."""
    if not tried:
        return set()
    with root.connect() as conn:
        return set(conn.execute(TRIED, _bound(wanted, tried=list(tried))).scalars())


def untried_page(
    root: Database, wanted: Wanted, tried: Iterable[str], start: int, count: int
) -> list[str]:
    """The problems never attempted that pass both filters, by id, from
    `start`."""
    if count <= 0:
        return []
    bound = _bound(wanted, tried=list(tried), start=start, count=count)
    with root.connect() as conn:
        return list(conn.execute(UNTRIED, bound).scalars())

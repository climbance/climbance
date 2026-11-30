"""The rows a request's ladders read from the corpus views, each card's fill
cut in SQL: `api/README.md`, Corpus reads.

`every` ranks a problem never attempted by its id alone, ahead of every
attempted one. So a card's fill opens on its problems the user never
attempted, by id, and a `LIMIT` past the rungs the cut must leave keeps every
problem the ladder can reach. The problems the user's log names are read whole
beside them, since each sorts by its own attempts.
"""

import json
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import RowMapping, text

from climb.ladder import PROBES, Corpus
from climb.problems.views import refreshed
from climb.schema import Card, ProblemDifficulty, ProblemHead
from climb.schema.rating import BANDS, band
from climb.storage import Database
from climb.techniques import narrower, with_ancestors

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

HEAD = (
    "sp.id, p.title, sp.target_template_id, sp.difficulty::text AS difficulty, sp.score, sp.codes"
)

# whether the spec's selector offers the problem
OFFERED = f"sp.codes && s.kinds AND (s.wanted IS NULL OR ({LABEL}) = ANY(s.wanted))"

# per template, its covering problems the user never attempted, in the order
# a ladder sorts them, cut past the skipped ones; then every covering problem
# the user attempted. One join and a window, where a query per template
# scanned the view per template. Ids sort in the "C" collation, as Python
# sorts them, which is also the cheaper sort
COVERING = text(f"""
    WITH s AS (
        SELECT * FROM jsonb_to_recordset(CAST(:specs AS jsonb))
            AS s(template text, kinds text[], wanted text[], n int)
    ), placed AS (
        SELECT
            tp.template_id,
            tp.matched_at,
            sp.*,
            s.n,
            row_number() OVER (
                PARTITION BY tp.template_id COLLATE "C"
                ORDER BY
                    sp.target_template_id IS DISTINCT FROM s.template,
                    NOT ({OFFERED}),
                    sp.id COLLATE "C"
            ) AS place
        FROM s
        JOIN template_problems tp ON tp.template_id = s.template
        JOIN served_problems sp ON sp.id = tp.problem_id
        WHERE NOT sp.id = ANY(CAST(:tried AS text[]))
    )
    SELECT sp.template_id, sp.matched_at, {HEAD}
    FROM placed sp
    JOIN problems p ON p.id = sp.id
    WHERE sp.place <= sp.n
    UNION ALL
    SELECT tp.template_id, tp.matched_at, {HEAD}
    FROM template_problems tp
    JOIN served_problems sp ON sp.id = tp.problem_id
    JOIN problems p ON p.id = sp.id
    WHERE tp.template_id = ANY(CAST(:templates AS text[]))
        AND sp.id = ANY(CAST(:tried AS text[]))
""")

# per spec, the problems the user never attempted among those carrying its
# codes and labels, by id and cut at its `n`; then per template, the first
# such problem written for it, which the pick offers on a due review. Each
# code's first `n` are read by index, and the spec's are among them
HEADS = text(f"""
    WITH s AS (
        SELECT * FROM jsonb_to_recordset(CAST(:specs AS jsonb))
            AS s(spec int, kinds text[], wanted text[], n int)
    ), cut AS (
        SELECT DISTINCT f.id
        FROM s
        CROSS JOIN LATERAL (
            SELECT one.id
            FROM unnest(s.kinds) AS k(code)
            CROSS JOIN LATERAL (
                SELECT sp.problem_id AS id
                FROM served_problem_codes sp
                WHERE sp.code = k.code
                    AND NOT sp.problem_id = ANY(CAST(:tried AS text[]))
                    AND (s.wanted IS NULL OR ({LABEL}) = ANY(s.wanted))
                ORDER BY sp.problem_id COLLATE "C"
                LIMIT s.n
            ) one
            GROUP BY one.id
            ORDER BY one.id COLLATE "C"
            LIMIT s.n
        ) f
    )
    SELECT {HEAD}
    FROM cut
    JOIN served_problems sp ON sp.id = cut.id
    JOIN problems p ON p.id = sp.id
    UNION ALL
    SELECT {HEAD}
    FROM (
        SELECT DISTINCT ON (sp.target_template_id) sp.*
        FROM served_problems sp
        WHERE sp.target_template_id = ANY(CAST(:written AS text[]))
            AND NOT sp.id = ANY(CAST(:tried AS text[]))
        ORDER BY sp.target_template_id, sp.id COLLATE "C"
    ) sp
    JOIN problems p ON p.id = sp.id
""")


@dataclass(frozen=True, slots=True)
class Wanted:
    """What a request's ladders read beyond the cards' own rows."""

    # the problems the user's log names, read whole by the caller
    named: Iterable[ProblemHead]
    tried: set[str]  # the problems the user ever attempted
    sat: int  # how many problems the user's sittings name, the most a run skipped
    probes: bool = False  # a start draws probes from the card's technique
    written: bool = False  # the pick offers a problem written for a due template


def bounded(root: Database, cards: list[Card], wanted: Wanted) -> Corpus:
    """A corpus holding each card's covering rows and the head of its fill."""
    if not cards:
        return Corpus.bounded(wanted.named, {}, {})
    refreshed(root)
    templates = [one.id for card in cards for one in card.templates]
    tried = sorted(wanted.tried)
    heads: dict[str, ProblemHead] = {}
    covered: dict[str, list[str]] = {}
    placed: dict[tuple[str, str], datetime] = {}
    # past every problem a run skipped, to the first a rung can hold
    covering = [
        {**_selector(card), "template": one.id, "n": wanted.sat + 1}
        for card in cards
        for one in card.templates
    ]
    fill = [
        {**spec, "spec": n}
        for n, spec in enumerate(spec for card in cards for spec in _specs(card, wanted))
    ]
    with root.connect() as conn:
        found = conn.execute(
            COVERING, {"specs": json.dumps(covering), "templates": templates, "tried": tried}
        )
        for row in found.mappings():
            heads[row["id"]] = _head(row)
            covered.setdefault(row["template_id"], []).append(row["id"])
            placed[(row["template_id"], row["id"])] = row["matched_at"]
        written = templates if wanted.written else []
        rows = conn.execute(
            HEADS, {"specs": json.dumps(fill), "written": written, "tried": tried}
        ).mappings()
        heads |= {row["id"]: _head(row) for row in rows}
    heads |= {one.id: one for one in wanted.named}
    covered = {template: sorted(ids) for template, ids in covered.items()}
    return Corpus.bounded(heads.values(), covered, placed)


def _selector(card: Card) -> dict[str, Any]:
    labels = [one.value for one in card.selector.difficulty] or None
    return {
        "kinds": [card.selector.technique, *narrower(card.selector.technique)],
        "wanted": labels,
    }


def _specs(card: Card, wanted: Wanted) -> list[dict[str, Any]]:
    """The fill's head: past a rung per template, every skipped problem and
    `size` more, and as far again on the easy problems, so the easy rung is
    the one the whole corpus would give."""
    kinds, labels = _selector(card).values()
    past = len(card.templates) + wanted.sat
    specs = [{"kinds": kinds, "wanted": labels, "n": max(card.selector.size, 1) + past}]
    if labels is None or ProblemDifficulty.EASY.value in labels:
        specs.append({"kinds": kinds, "wanted": [ProblemDifficulty.EASY.value], "n": past + 1})
    if wanted.probes:
        # past every rung the ladder can hold
        rungs = len(card.templates) + max(card.selector.size, 1) + 1
        specs.append({"kinds": kinds, "n": PROBES + rungs})
    return specs


def _head(row: RowMapping) -> ProblemHead:
    score = row["score"]
    return ProblemHead(
        id=row["id"],
        title=row["title"],
        techniques=sorted(with_ancestors(row["codes"])),
        difficulty=band(score) if score is not None else row["difficulty"],
        target_template_id=row["target_template_id"],
    )


__all__ = ["Wanted", "bounded"]

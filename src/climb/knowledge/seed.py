"""Seeding a module: `cli/seed.md`."""

from collections.abc import Callable, Iterable
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel
from sqlalchemy import ColumnElement, Connection, Table, delete, insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert

from climb.ids import new_id
from climb.knowledge.check import COLUMNS, refusals
from climb.knowledge.concepts import stored
from climb.knowledge.diagrams import (
    Drawer,
    DrawError,
    MermaidCli,
    mermaid_sources,
    store,
    undrawn,
)
from climb.knowledge.files import ModuleSource
from climb.knowledge.table import concepts, lessons, modules, questions, subtopics, topics
from climb.schema import Concept, Module, Question
from climb.storage import Database


class ModuleSeedResult(BaseModel):
    topics: int = 0
    subtopics: int = 0
    questions: int = 0
    lessons: int = 0
    concepts: int = 0
    diagrams: int = 0  # drawn by this seed, the rest drawn before
    retired: int = 0
    refused: list[str] = []


def seed_module(
    source: ModuleSource,
    *,
    root: Database,
    drawer: Drawer | None = None,
    progress: Callable[[str, int], None] = lambda stage, count: None,
) -> ModuleSeedResult:
    """Checks the module whole, draws each Mermaid source not yet drawn, then
    refreshes every row by slug, minting ids for the new ones and retiring the
    ones the files no longer hold."""
    if found := refusals(source):
        return ModuleSeedResult(refused=found)
    sources = mermaid_sources(source)
    tool, todo, drawn = "", list[str](), list[tuple[str, str]]()
    if sources:
        drawer = drawer or MermaidCli()
        # drawn before the transaction, since a draw takes about a second
        try:
            tool = drawer.version()
            with root.connect() as conn:
                todo = undrawn(conn, sources, tool)
            drawn = drawer.draw(todo) if todo else []
        except DrawError as error:
            return ModuleSeedResult(refused=[f"diagrams: {error}"])
        progress("diagrams", len(todo))
    result = ModuleSeedResult(diagrams=len(todo))
    with root.begin() as conn:
        existing = conn.execute(
            select(modules.c.id, modules.c.retired_at)
            .where(modules.c.slug == source.slug)
            .with_for_update()
        ).one_or_none()
        if existing is not None and existing.retired_at is not None:
            return ModuleSeedResult(refused=[f"module {source.slug} is retired"])
        existing_id = existing.id if existing is not None else None
        retired = set(
            conn.scalars(
                select(questions.c.slug).where(
                    questions.c.module_id == existing_id, questions.c.retired_at.is_not(None)
                )
            )
        )
        reused = [
            f"{raw['id']}: a retired slug is never reused"
            for bank in source.banks
            for raw in bank.questions
            if raw["id"] in retired
        ]
        if reused:
            return ModuleSeedResult(refused=reused)
        store(conn, todo, drawn, tool)
        module_id = _module(conn, source, existing_id)
        subs = _topics(conn, source, module_id, result)
        progress("subtopics", result.subtopics)
        result.questions = _questions(conn, source, module_id, subs, result)
        progress("questions", result.questions)
        result.lessons = _lessons(conn, source, module_id, result)
        progress("lessons", result.lessons)
        result.concepts = _concepts(conn, source, module_id)
        progress("concepts", result.concepts)
    return result


def _module(conn: Connection, source: ModuleSource, found: str | None) -> str:
    course = source.course
    graph = {key: value for key, value in (source.graph or {}).items() if key != "lesson"}
    module = Module.model_validate(
        {
            "id": found or new_id(),
            "slug": source.slug,
            "title": course["title"],
            "summary": course.get("summary"),
            "position": course.get("order", 100),
            "pass_ratio": course["pass_ratio"],
            "kinds": course["kinds"],
            "code_kinds": course.get("code_kinds", []),
            "code_lang": course.get("code_lang"),
            "graph": graph or None,
        }
    )
    return _stored(conn, modules, found, module)


def _topics(
    conn: Connection, source: ModuleSource, module_id: str, result: ModuleSeedResult
) -> dict[str, str]:
    """Writes the topics and their subtopics, and returns each subtopic's id by
    its slug."""
    held = {row["slug"]: row for row in _rows(conn, topics, topics.c.module_id == module_id)}
    stored = {row["id"]: row for row in held.values()}
    listed = source.course.get("topic", [])
    rows: list[dict[str, Any]] = []
    for position, topic in enumerate(listed):
        found = held.pop(topic["slug"], None)
        rows.append(
            {
                "id": found["id"] if found else new_id(),
                "module_id": module_id,
                "slug": topic["slug"],
                "retired_at": None,
                "title": topic["title"],
                "optional": topic.get("optional", False),
                "position": position,
            }
        )
    _write(conn, topics, rows, stored)
    ids = [row["id"] for row in rows]
    held_subs = {
        (row["topic_id"], row["slug"]): row
        for row in _rows(conn, subtopics, subtopics.c.topic_id.in_(ids))
    }
    stored_subs = {row["id"]: row for row in held_subs.values()}
    subs: dict[str, str] = {}
    sub_rows: list[dict[str, Any]] = []
    for topic, topic_id in zip(listed, ids, strict=True):
        titles = topic.get("sub_titles", {})
        techniques = topic.get("sub_techniques", {})
        for at, slug in enumerate(topic["subs"]):
            found = held_subs.pop((topic_id, slug), None)
            subs[slug] = found["id"] if found else new_id()
            sub_rows.append(
                {
                    "id": subs[slug],
                    "topic_id": topic_id,
                    "slug": slug,
                    "retired_at": None,
                    "position": at,
                    "title": titles.get(slug),
                    "techniques": techniques.get(slug, []),
                }
            )
        result.subtopics += len(topic["subs"])
    _write(conn, subtopics, sub_rows, stored_subs)
    result.retired += _retire(conn, subtopics, [row["id"] for row in held_subs.values()])
    result.topics = len(listed)
    gone = [row["id"] for row in held.values()]
    # a removed topic's subtopics go with it, or they stay live under nothing
    orphaned = _rows(conn, subtopics, subtopics.c.topic_id.in_(gone))
    result.retired += _retire(conn, subtopics, [row["id"] for row in orphaned])
    result.retired += _retire(conn, topics, gone)
    return subs


def _questions(
    conn: Connection,
    source: ModuleSource,
    module_id: str,
    subs: dict[str, str],
    result: ModuleSeedResult,
) -> int:
    within = questions.c.module_id == module_id
    held = {row["slug"]: row for row in _rows(conn, questions, within)}
    stored = {row["id"]: row for row in held.values()}
    rows: list[dict[str, Any]] = []
    for bank in source.banks:
        for position, raw in enumerate(bank.questions):
            form = raw.get("format", "choice")
            found = held.pop(raw["id"], None)
            # validated, so the JSONB columns hold what passed the model
            question = Question.model_validate(
                {
                    "id": found["id"] if found else new_id(),
                    "module_id": module_id,
                    "subtopic_id": subs[bank.sub],
                    "slug": raw["id"],
                    "position": position,
                    "level": raw["level"],
                    "kind": raw["kind"],
                    # `card` collides with a Card here: the glossary's `open`
                    "format": "open" if form == "card" else form,
                    "prompt": raw["prompt"],
                    "code": raw.get("code"),
                    "lesson": raw.get("lesson"),
                    "body": {key: value for key, value in raw.items() if key not in COLUMNS},
                }
            )
            rows.append(question.model_dump())
    _write(conn, questions, rows, stored)
    result.retired += _retire(conn, questions, [row["id"] for row in held.values()])
    return len(rows)


def _lessons(
    conn: Connection, source: ModuleSource, module_id: str, result: ModuleSeedResult
) -> int:
    within = lessons.c.module_id == module_id
    held = {row["slug"]: row for row in _rows(conn, lessons, within)}
    stored = {row["id"]: row for row in held.values()}
    authored: dict[str, dict[str, Any]] = (source.graph or {}).get("lesson", {})
    rows: list[dict[str, Any]] = []
    for slug, lesson in authored.items():
        found = held.pop(slug, None)
        rows.append(
            {
                "id": found["id"] if found else new_id(),
                "module_id": module_id,
                "slug": slug,
                "retired_at": None,
                "title": lesson["title"],
                "text": source.lesson_texts[slug],
                "minutes": lesson.get("minutes"),
                "pretest": lesson.get("pretest", 2),
                "teaches": lesson.get("teaches", []),
                "needs": lesson.get("needs", []),
            }
        )
    _write(conn, lessons, rows, stored)
    result.retired += _retire(conn, lessons, [row["id"] for row in held.values()])
    return len(authored)


def _concepts(conn: Connection, source: ModuleSource, module_id: str) -> int:
    conn.execute(delete(concepts).where(concepts.c.module_id == module_id))
    rows = [
        stored(raw, id=new_id(), module_id=module_id).model_dump()
        for raw in source.concepts.values()
    ]
    if rows:
        conn.execute(insert(concepts), rows)
    return len(rows)


def _rows(conn: Connection, table: Table, condition: ColumnElement[bool]) -> list[dict[str, Any]]:
    return [dict(row) for row in conn.execute(select(table).where(condition)).mappings()]


def _write(
    conn: Connection, table: Table, rows: list[dict[str, Any]], stored: dict[str, dict[str, Any]]
) -> None:
    """The rows that are new or differ from what is stored, in one statement.
    Through a tunnel each statement waits a round trip, so none is sent per
    row, and a row already stored as authored is not sent at all."""
    changed = [
        row
        for row in rows
        if (held := stored.get(row["id"])) is None
        or any(held.get(name) != value for name, value in row.items())
    ]
    if not changed:
        return
    statement = pg_insert(table)
    columns = [name for name in changed[0] if name != "id"]
    conn.execute(
        statement.on_conflict_do_update(
            index_elements=["id"], set_={name: statement.excluded[name] for name in columns}
        ),
        changed,
    )


def _stored(conn: Connection, table: Table, found: str | None, record: Module) -> str:
    """A validated record, so the JSONB columns hold what passed the model."""
    if found is None:
        conn.execute(insert(table).values(record.model_dump()))
    else:
        conn.execute(
            update(table).where(table.c.id == found).values(record.model_dump(exclude={"id"}))
        )
    return record.id


def _retire(conn: Connection, table: Table, held: Iterable[str]) -> int:
    ids = list(held)
    if not ids:
        return 0
    live = table.c.id.in_(ids) & table.c.retired_at.is_(None)
    return conn.execute(update(table).where(live).values(retired_at=datetime.now(UTC))).rowcount


def retire_module(slug: str, *, root: Database) -> int:
    """Retires a module whose files are gone, with every row it holds, and
    returns how many rows were retired. Its slugs are never seeded again."""
    with root.begin() as conn:
        found = conn.scalar(select(modules.c.id).where(modules.c.slug == slug).with_for_update())
        if found is None:
            raise LookupError(f"no module '{slug}'")
        conn.execute(delete(concepts).where(concepts.c.module_id == found))
        held = select(topics.c.id).where(topics.c.module_id == found)
        subs = select(subtopics.c.id).where(subtopics.c.topic_id.in_(held))
        return sum(
            _retire(conn, table, conn.execute(select(table.c.id).where(where)).scalars())
            for table, where in [
                (questions, questions.c.module_id == found),
                (lessons, lessons.c.module_id == found),
                (subtopics, subtopics.c.id.in_(subs)),
                (topics, topics.c.module_id == found),
                (modules, modules.c.id == found),
            ]
        )


def seeded_modules(*, root: Database) -> set[str]:
    """The slugs of the modules seeded and not retired, which a card names."""
    with root.connect() as conn:
        return set(
            conn.execute(select(modules.c.slug).where(modules.c.retired_at.is_(None))).scalars()
        )


def seeded_subtopics(*, root: Database) -> set[str]:
    """Each live subtopic, spelled as a citation names it."""
    live = (
        select(modules.c.slug, topics.c.slug, subtopics.c.slug)
        .join(topics, topics.c.module_id == modules.c.id)
        .join(subtopics, subtopics.c.topic_id == topics.c.id)
        .where(modules.c.retired_at.is_(None), subtopics.c.retired_at.is_(None))
    )
    with root.connect() as conn:
        return {"/".join(row) for row in conn.execute(live)}


def seeded_concepts(module: str, *, root: Database, slug: str | None = None) -> list[Concept]:
    """A live module's concepts, by level then slug, or the one `slug` names.
    None for an unknown one."""
    live = (
        select(concepts)
        .join(modules, concepts.c.module_id == modules.c.id)
        .where(modules.c.slug == module, modules.c.retired_at.is_(None))
        .order_by(concepts.c.level, concepts.c.slug)
    )
    if slug is not None:
        live = live.where(concepts.c.slug == slug)
    with root.connect() as conn:
        return [Concept.model_validate(dict(row)) for row in conn.execute(live).mappings()]

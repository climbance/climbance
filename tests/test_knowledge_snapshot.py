from fastapi.testclient import TestClient
from helpers import browsing, seed_problem
from sqlalchemy import event
from test_seed_knowledge import (
    CHOICE,
    COURSE,
    GRAPH,
    OPEN,
    OPTIONAL_TOPIC,
    TEACHING,
    authored,
    rows,
    titled,
)

from climb.api.app import create_app
from climb.knowledge import read_module, seed_module
from climb.knowledge.table import topics
from climb.storage import Database, version_of

USER = "u-4f9c2a"


def snapshot(database, tmp_path, **files) -> dict:
    seed_module(read_module(authored(tmp_path, **files)), root=database)
    client = browsing(database, USER)
    client.app.state.hosted_author = USER
    response = client.get("/api/author/knowledge/snapshot")
    assert response.status_code == 200
    return response.json()


def test_the_learner_snapshot_releases_only_foundations(database, tmp_path):
    path = authored(tmp_path)
    (path / "graph.toml").write_text(
        GRAPH + '\n[lesson.advanced]\ntitle = "Advanced"\nfile = "lessons/advanced.md"\n'
        'teaches = ["types@1"]\n'
    )
    (path / "lessons" / "advanced.md").write_text("# Unreleased lesson\n")
    seed_module(read_module(path), root=database)
    client = browsing(database, USER)
    assert client.get("/api/author/knowledge/snapshot").status_code == 403

    (released,) = client.get("/api/knowledge/snapshot").json()["courses"]
    assert [(q["id"], q["level"]) for q in released["questions"]] == [("types-1", 0)]
    assert released["questions"][0]["lesson"] == "names#binding"
    assert set(released["lesson_bodies"]) == {"names"}
    assert set(released["graph"]["lesson"]) == {"names"}

    client.app.state.hosted_author = USER
    (authored_course,) = client.get("/api/author/knowledge/snapshot").json()["courses"]
    assert {q["level"] for q in authored_course["questions"]} == {0, 1}
    assert set(authored_course["lesson_bodies"]) == {"names", "advanced"}


def test_the_learner_snapshot_respects_the_module_release_level(database, tmp_path):
    advanced = OPEN.replace('lesson = "names"', 'lesson = "advanced"')
    path = authored(tmp_path, types=CHOICE + advanced)
    graph = GRAPH.replace("format = 2", "format = 2\nreleased_level = 1")
    (path / "graph.toml").write_text(
        graph + '\n[lesson.advanced]\ntitle = "Advanced"\nfile = "lessons/advanced.md"\n'
        'teaches = ["types@1"]\nneeds = ["lesson:names"]\n'
    )
    (path / "lessons" / "advanced.md").write_text("# Advanced lesson\n")
    assert not seed_module(read_module(path), root=database).refused
    client = browsing(database, USER)
    (released,) = client.get("/api/knowledge/snapshot").json()["courses"]
    assert released["graph"]["released_level"] == 1
    assert released["graph"]["lesson"]["advanced"]["needs"] == ["lesson:names"]
    types = [q for q in released["questions"] if q["sub"] == "types"]
    assert [(q["id"], q["level"], q["lesson"]) for q in types] == [
        ("types-1", 0, "names#binding"),
        ("types-2", 1, "advanced"),
    ]
    assert set(released["lesson_bodies"]) == {"names", "advanced"}


def test_the_snapshot_is_at_format_6(database, tmp_path):
    """Format 6, so the app's loader stays as it is: `api/snapshot.md`."""
    served = snapshot(database, tmp_path)

    assert served["format"] == 6
    assert served["rules"]["fsrs"]["enable_fuzzing"] is False
    assert served["rules"]["levels"] == {
        "0": "Foundation",
        "1": "Associate",
        "2": "Professional",
        "3": "Expert",
    }


def test_a_module_reads_as_a_snapshot_course(database, tmp_path):
    (course,) = snapshot(database, tmp_path)["courses"]

    assert course["slug"] == "python"
    assert course["definition"]["topic"] == [
        {"slug": "core", "title": "Core", "subs": ["types", "flow"]}
    ]
    assert [(q["id"], q["topic"], q["sub"]) for q in course["questions"]] == [
        ("types-1", "core", "types"),
        ("types-2", "core", "types"),
        ("flow-1", "core", "flow"),
    ]


def test_an_optional_topic_seeds_and_reaches_the_snapshot(database, tmp_path):
    """The snapshot marks an optional topic in its authored position."""
    course = COURSE.replace("[[topic]]", OPTIONAL_TOPIC + "\n[[topic]]")
    graph = GRAPH.replace("format = 2\n", 'format = 2\nneeds = { more = ["types"] }\n')
    (served,) = snapshot(database, tmp_path, course=course, graph=graph)["courses"]

    stored = sorted(
        (row["position"], row["slug"], row["optional"]) for row in rows(database, topics)
    )
    assert stored == [(0, "extra", True), (1, "core", False)]
    assert served["definition"]["topic"] == [
        {"slug": "extra", "title": "Extra", "subs": ["more"], "optional": True},
        {"slug": "core", "title": "Core", "subs": ["types", "flow"]},
    ]


def test_an_open_question_reaches_the_app_as_a_card(database, tmp_path):
    """The rename stops at the engine's edge, where the wire still reads
    `card`."""
    (course,) = snapshot(database, tmp_path)["courses"]

    formats = {q["id"]: q.get("format", "choice") for q in course["questions"]}
    assert formats == {"types-1": "choice", "types-2": "card", "flow-1": "short"}


def test_a_question_reads_back_as_it_was_authored(database, tmp_path):
    (course,) = snapshot(database, tmp_path)["courses"]

    first = course["questions"][0]
    assert first["level"] == 0
    assert first["answer"] == ["B"]
    assert first["lesson"] == "names#binding"
    assert "code" not in first


def test_lessons_reach_the_app_with_their_bodies(database, tmp_path):
    (course,) = snapshot(database, tmp_path)["courses"]

    assert course["graph"]["format"] == 2
    assert course["graph"]["lesson"]["names"]["teaches"] == ["types@0"]
    assert course["lesson_bodies"]["names"].startswith("# Names")


def test_a_snapshot_overlapping_publication_reads_one_complete_revision(database, tmp_path):
    seed_module(read_module(authored(tmp_path)), root=database)
    revised = read_module(
        authored(
            tmp_path / "next",
            course=COURSE.replace('title = "Python"', 'title = "Revised"'),
            types=CHOICE.replace("Which is mutable?", "Revised prompt"),
        )
    )
    publisher = Database(engine=database.engine)
    published = False

    def publish_after_module_read(_conn, _cursor, statement, *_rest):
        nonlocal published
        if not published and "FROM modules" in statement:
            published = True
            assert not seed_module(revised, root=publisher).refused

    client = browsing(database, USER)
    event.listen(database.engine, "after_cursor_execute", publish_after_module_read)
    try:
        first = client.get("/api/knowledge/snapshot")
    finally:
        event.remove(database.engine, "after_cursor_execute", publish_after_module_read)
    assert published
    second = client.get("/api/knowledge/snapshot", headers={"if-none-match": first.headers["etag"]})
    for reply, title, prompt in [
        (first, "Python", "Which is mutable?"),
        (second, "Revised", "Revised prompt"),
    ]:
        (course,) = reply.json()["courses"]
        assert course["definition"]["title"] == title
        assert next(q["prompt"] for q in course["questions"] if q["id"] == "types-1") == prompt


def test_a_retired_question_is_not_served(database, tmp_path):
    seed_module(read_module(authored(tmp_path)), root=database)

    (course,) = snapshot(database, tmp_path / "again", types=CHOICE)["courses"]

    assert [q["id"] for q in course["questions"]] == ["types-1", "flow-1"]


def test_the_snapshot_needs_a_signed_in_user(database):
    assert TestClient(create_app(database)).get("/api/knowledge/snapshot").status_code == 401


def test_an_unchanged_snapshot_answers_304(database, tmp_path):
    """The app syncs often, and the content moves only at a seed."""
    seed_module(read_module(authored(tmp_path)), root=database)
    client = browser_of(database)
    first = client.get("/api/knowledge/snapshot")

    again = client.get("/api/knowledge/snapshot", headers={"if-none-match": first.headers["etag"]})

    assert again.status_code == 304


def test_only_released_content_changes_the_learner_snapshot_s_tag(database, tmp_path):
    seed_module(read_module(authored(tmp_path)), root=database)
    client = browser_of(database)
    first = client.get("/api/knowledge/snapshot").headers["etag"]

    seed_module(read_module(authored(tmp_path / "again", types=CHOICE)), root=database)

    assert client.get("/api/knowledge/snapshot").headers["etag"] == first

    types = CHOICE.replace("Which is mutable?", "Which of these is mutable?")
    seed_module(read_module(authored(tmp_path / "changed", types=types)), root=database)

    assert client.get("/api/knowledge/snapshot").headers["etag"] != first


def test_an_unchanged_snapshot_answers_304_without_reading_the_content(database, tmp_path):
    """The 304 costs the session and the corpus version: the body cost about
    170 ms on prod's content."""
    seed_module(read_module(authored(tmp_path)), root=database)
    client = browser_of(database)
    tag = client.get("/api/knowledge/snapshot").headers["etag"]
    sent: list[str] = []
    listen = lambda _c, _r, statement, *_: sent.append(statement)  # noqa: E731
    event.listen(database.engine, "after_cursor_execute", listen)
    try:
        again = client.get("/api/knowledge/snapshot", headers={"if-none-match": tag})
    finally:
        event.remove(database.engine, "after_cursor_execute", listen)

    assert again.status_code == 304
    assert [one for one in sent if "modules" in one] == []


def test_a_seed_and_a_stored_problem_each_move_the_corpus_version(database, tmp_path):
    """The version a request compares before it rebuilds a corpus read moves at
    every write to the corpus or the content, `climb`'s off the server too."""
    with database.engine.connect() as conn:
        seen = [version_of(conn)]
    seed_module(read_module(authored(tmp_path)), root=database)
    with database.engine.connect() as conn:
        seen.append(version_of(conn))
    seed_problem(database, id="p1", techniques=["two-pointers"])
    with database.engine.connect() as conn:
        seen.append(version_of(conn))

    assert seen == sorted(set(seen))


def test_a_stored_problem_leaves_the_snapshot_s_tag(database, tmp_path):
    """The tag is the body's hash, so a landing moving the corpus version alone
    sends no client the unchanged snapshot again."""
    seed_module(read_module(authored(tmp_path)), root=database)
    client = browser_of(database)
    tag = client.get("/api/knowledge/snapshot").headers["etag"]

    seed_problem(database, id="p1", techniques=["two-pointers"])
    again = client.get("/api/knowledge/snapshot", headers={"if-none-match": tag})

    assert again.status_code == 304


def browser_of(database):
    return browsing(database, USER)


def test_a_titled_subtopic_reaches_the_app_by_its_title(database, tmp_path):
    seed_module(read_module(titled(tmp_path)), root=database)

    (course,) = browser_of(database).get("/api/knowledge/snapshot").json()["courses"]
    assert course["definition"]["topic"][0]["sub_titles"] == {"types": "Mutability and identity"}


def test_a_topic_with_no_titles_stays_at_format_6(database, tmp_path):
    """The key is left out, so a module without titles stays at format 6."""
    (course,) = snapshot(database, tmp_path)["courses"]

    assert "sub_titles" not in course["definition"]["topic"][0]


def test_a_subtopic_s_technique_reaches_the_app(database, tmp_path):
    seed_module(read_module(titled(tmp_path, TEACHING)), root=database)

    (course,) = browser_of(database).get("/api/knowledge/snapshot").json()["courses"]
    assert course["definition"]["topic"][0]["sub_techniques"] == {"flow": ["binary-search"]}


def test_a_topic_naming_no_technique_stays_at_format_6(database, tmp_path):
    """The key is left out, so a module naming none stays at format 6."""
    (course,) = snapshot(database, tmp_path)["courses"]

    assert "sub_techniques" not in course["definition"]["topic"][0]


def test_a_module_s_summary_reaches_the_app(database, tmp_path):
    """A summary in `course.toml` is served on the module's definition."""
    summary = 'title = "Python"\nsummary = "The language itself."\n'
    course = COURSE.replace('title = "Python"\n', summary)
    (served,) = snapshot(database, tmp_path, course=course)["courses"]

    assert served["definition"]["summary"] == "The language itself."


def test_a_module_with_no_summary_stays_at_format_6(database, tmp_path):
    """The key is left out, so a module without a summary stays at format 6."""
    (served,) = snapshot(database, tmp_path)["courses"]

    assert "summary" not in served["definition"]

from concurrent.futures import ThreadPoolExecutor
from time import monotonic, sleep

import pytest
from fastapi.testclient import TestClient
from helpers import browsing
from sqlalchemy import event, text
from test_seed_knowledge import authored

from climb.api.app import create_app
from climb.knowledge import read_module, seed_module, sync
from climb.log import whole_log

USER = "u-4f9c2a"
OTHER = "u-7d31b0"
T = "2026-11-09T10:00:00+00:00"


def attempt(client_id: str, **fields) -> dict:
    return {"kind": "attempt", "client_id": client_id, "t": T, "course": "python", "id": "types-1",
            "ok": True, **fields}  # fmt: skip


def synced(database, tmp_path, records, *, user=USER, since=None) -> dict:
    seed_module(read_module(authored(tmp_path)), root=database)
    body = {"device": "phone", "records": records, "since": since or {}}
    response = browsing(database, user).post("/api/knowledge/sync", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def test_an_answer_is_stored_and_returned_as_it_was_sent(database, tmp_path):
    result = synced(database, tmp_path, [attempt("c1", guess=True)])

    assert result["stored"] == 1
    (back,) = result["records"]
    assert back == {**attempt("c1", guess=True), "device": "phone"}


def test_an_outbox_for_another_account_is_refused_before_sync(database, tmp_path):
    seed_module(read_module(authored(tmp_path)), root=database)
    body = {"device": "web", "user_id": USER, "records": [attempt("offline")]}

    changed = browsing(database, OTHER).post("/api/knowledge/sync", json=body)
    assert changed.status_code == 409
    assert whole_log(database, OTHER).answers == []

    original = browsing(database, USER)
    assert original.post("/api/knowledge/sync", json=body).json()["stored"] == 1
    assert original.post("/api/knowledge/sync", json=body).json()["known"] == 1


def test_a_record_sent_twice_is_stored_once(database, tmp_path):
    """A retried upload writes nothing twice: `api/knowledge-log.md`."""
    synced(database, tmp_path, [attempt("c1")])

    again = synced(database, tmp_path / "again", [attempt("c1")])

    assert (again["stored"], again["known"]) == (0, 1)
    assert len(again["records"]) == 1


def test_an_open_answer_carries_its_ticks(database, tmp_path):
    ticked = attempt("c1", id="types-2", ok=False, grade="p", missed=[1], traps=[0])

    (back,) = synced(database, tmp_path, [ticked])["records"]

    assert (back["grade"], back["missed"], back["traps"]) == ("p", [1], [0])


def test_the_wire_s_drill_and_level_exam_map_to_the_store_s_names(database, tmp_path):
    """Stored under the store's names, returned under the wire's, which the
    clients still write."""
    sessions = [
        {"kind": "session", "client_id": "s1", "t": T, "mode": "drill", "score": 3, "n": 4},
        {"kind": "session", "client_id": "s2", "t": T, "mode": "exam-L2", "score": 30, "n": 40},
    ]

    back = synced(database, tmp_path, sessions)["records"]

    assert [one["mode"] for one in back] == ["drill", "exam-L2"]


def test_a_baseline_test_round_trips_with_its_measured_answers(database, tmp_path):
    """The delayed test is read from these answers four weeks on, by topic."""
    session = {"kind": "session", "client_id": "s1", "t": T, "mode": "baseline", "score": 1,
               "n": 1, "course": "python", "topic": "core", "level": 0}  # fmt: skip
    answer = attempt("c1", measure="baseline")

    result = synced(database, tmp_path, [session, answer])

    assert result["refused"] == []
    back = {line["kind"]: line for line in result["records"]}
    assert back["attempt"]["measure"] == "baseline"
    assert {k: back["session"][k] for k in ("mode", "course", "topic", "level")} == {
        "mode": "baseline",
        "course": "python",
        "topic": "core",
        "level": 0,
    }


def test_a_placement_s_lines_are_refused(database, tmp_path):
    """A browser's copy older than the cut may still hold them in its outbox."""
    session = {"kind": "session", "client_id": "s1", "t": T, "mode": "placement", "score": 1,
               "n": 1, "course": "python", "topic": "core"}  # fmt: skip

    result = synced(database, tmp_path, [session, attempt("c1", measure="placement")])

    assert [one["client_id"] for one in result["refused"]] == ["s1", "c1"]
    assert result["records"] == []


def test_a_baseline_test_naming_no_topic_is_refused(database, tmp_path):
    session = {"kind": "session", "client_id": "s1", "t": T, "mode": "baseline", "score": 0,
               "n": 0, "course": "python", "topic": "nowhere", "level": 0}  # fmt: skip

    (refused,) = synced(database, tmp_path, [session])["refused"]

    assert "nowhere" in str(refused)


def test_a_certification_s_lines_are_refused(database, tmp_path):
    """An installed app older than the cut still sends them: each is refused,
    so it leaves the outbox, and the lines beside it are stored."""
    lines = [
        {"kind": "cert", "client_id": "x1", "t": T, "course": "python",
         "cert": "python-all-expert", "score": 28, "n": 30, "passed": False},
        {"kind": "session", "client_id": "s1", "t": T,
         "mode": "cert-python-core-associate", "score": 8, "n": 10},
        {"kind": "session", "client_id": "s2", "t": T, "mode": "exam-L1", "score": 8, "n": 10},
    ]  # fmt: skip

    result = synced(database, tmp_path, lines)

    assert [one["client_id"] for one in result["refused"]] == ["x1", "s1"]
    assert [one["mode"] for one in result["records"]] == ["exam-L1"]


@pytest.mark.parametrize("status", ["paused", "archived"])
def test_statuses_and_lesson_marks_round_trip(database, tmp_path, status):
    records = [
        {"kind": "status", "client_id": "m1", "t": T, "course": "python", "status": status},
        {"kind": "lesson", "client_id": "l1", "t": T, "course": "python", "lesson": "names",
         "status": "undone"},
    ]  # fmt: skip

    back = synced(database, tmp_path, records)["records"]

    assert {one["kind"]: one.get("status") for one in back} == {
        "status": status,
        "lesson": "undone",
    }
    (saved,) = whole_log(database, USER).module_status_changes
    assert saved.status == status


def setting(client_id: str, name: str, n: int) -> dict:
    return {"kind": "setting", "client_id": client_id, "t": T, "name": name, "n": n}


def test_the_settings_and_a_raise_round_trip(database, tmp_path):
    """None names content, so every device receives each as sent."""
    records = [
        setting("d1", "new_per_day", 15),
        setting("e1", "exam_size", 30),
        {"kind": "raise", "client_id": "r1", "t": T, "n": 5},
    ]

    back = synced(database, tmp_path, records)["records"]

    assert {one.get("name", one["kind"]): one["n"] for one in back} == {
        "new_per_day": 15,
        "exam_size": 30,
        "raise": 5,
    }


def test_a_setting_out_of_its_range_is_refused(database, tmp_path):
    """An exam samples one question at least, and a day may allow no new one."""
    records = [setting("e1", "exam_size", 0), setting("d1", "new_per_day", 0)]

    result = synced(database, tmp_path, records)

    assert [one["client_id"] for one in result["refused"]] == ["e1"]
    assert result["stored"] == 1


def test_a_setting_the_engine_does_not_know_is_refused(database, tmp_path):
    result = synced(database, tmp_path, [setting("x1", "volume", 3)])

    assert [one["client_id"] for one in result["refused"]] == ["x1"]


def test_a_raise_adds_at_least_one_question(database, tmp_path):
    result = synced(database, tmp_path, [{"kind": "raise", "client_id": "r1", "t": T, "n": 0}])

    assert [one["client_id"] for one in result["refused"]] == ["r1"]


def test_the_module_order_round_trips_by_slug(database, tmp_path):
    """Stored as minted ids, returned as the slugs the client sent."""
    order = {"kind": "order", "client_id": "o1", "t": T, "courses": ["python"]}

    (back,) = synced(database, tmp_path, [order])["records"]

    assert back["courses"] == ["python"]


def test_an_order_naming_an_unknown_module_is_refused(database, tmp_path):
    order = {"kind": "order", "client_id": "o1", "t": T, "courses": ["python", "nowhere"]}

    result = synced(database, tmp_path, [order])

    assert result["refused"] == [{"client_id": "o1", "reason": "unknown module nowhere"}]


def test_an_order_that_is_no_list_of_slugs_is_refused(database, tmp_path):
    order = {"kind": "order", "client_id": "o1", "t": T, "courses": "python"}

    (refused,) = synced(database, tmp_path, [order])["refused"]

    assert refused["reason"] == "courses: a list of module slugs"


def test_a_record_naming_unknown_content_is_refused_alone(database, tmp_path):
    """One bad record leaves the rest of the upload stored, and the client
    learns which one to drop."""
    result = synced(database, tmp_path, [attempt("c1", id="nowhere-9"), attempt("c2")])

    assert result["stored"] == 1
    assert result["refused"] == [{"client_id": "c1", "reason": "unknown question python/nowhere-9"}]


def test_the_cursor_returns_only_what_came_after_it(database, tmp_path):
    first = synced(database, tmp_path, [attempt("c1")])

    later = synced(database, tmp_path / "again", [attempt("c2")], since=first["cursor"])

    assert [one["client_id"] for one in later["records"]] == ["c2"]


def test_two_devices_never_advance_past_an_uncommitted_answer(database, tmp_path):
    seed_module(read_module(authored(tmp_path)), root=database)
    client = browsing(database, USER)
    upload = {"device": "second", "records": [attempt("second")]}
    with ThreadPoolExecutor(max_workers=2) as pool:
        with database.transaction(), database.begin() as conn:
            sync(database, USER, "first", [attempt("first")], {})
            other = pool.submit(client.post, "/api/knowledge/sync", json=upload)
            blocked = text(
                "SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted "
                "AND pg_backend_pid() = ANY(pg_blocking_pids(pid)))"
            )
            deadline = monotonic() + 10
            while not other.done() and not conn.scalar(blocked):
                assert monotonic() < deadline, "the second upload never reached the store"
                sleep(0.01)
            read = pool.submit(
                client.post, "/api/knowledge/sync", json={"device": "reader", "records": []}
            ).result(timeout=10)
        assert other.result(timeout=10).status_code == 200
    before = read.json()
    later = client.post(
        "/api/knowledge/sync",
        json={
            "device": "reader",
            "records": [],
            "since": before["cursor"],
        },
    ).json()
    assert [r["client_id"] for r in before["records"] + later["records"]] == ["first", "second"]
    retried = client.post("/api/knowledge/sync", json={**upload, "since": later["cursor"]}).json()
    assert (retried["known"], retried["stored"], retried["records"]) == (1, 0, [])


def test_an_invalid_stint_or_lesson_does_not_discard_a_valid_answer(database, tmp_path):
    records = [
        {"kind": "session", "mode": "next", "n": 1, "score": 2},
        {"kind": "session", "mode": None, "n": 1, "score": 0},
        {"kind": "lesson", "course": "python", "lesson": "names", "status": "typo"},
    ]
    sent = [dict(line, t=T, client_id=str(i)) for i, line in enumerate(records)]
    result = synced(database, tmp_path, [*sent, attempt("answer")])
    assert result["stored"] == 1
    assert [line["client_id"] for line in result["refused"]] == ["0", "1", "2"]


def test_the_reply_names_whose_log_it_is(database, tmp_path):
    assert synced(database, tmp_path, [])["user_id"] == USER


def test_a_user_never_receives_another_user_s_records(database, tmp_path):
    synced(database, tmp_path, [attempt("c1")], user=OTHER)

    mine = synced(database, tmp_path / "again", [], user=USER)

    assert mine["records"] == []


def test_the_sync_needs_a_signed_in_user(database):
    client = TestClient(create_app(database), headers={"content-type": "application/json"})

    assert (
        client.post("/api/knowledge/sync", json={"device": "phone", "records": []}).status_code
        == 401
    )


@pytest.mark.parametrize(
    ("topic", "sub", "reason"),
    [("nowhere", None, "unknown topic nowhere"), ("core", "nowhere", "unknown subtopic nowhere")],
)
def test_a_focus_naming_unknown_content_is_refused(database, tmp_path, topic, sub, reason):
    """A line stored degraded would keep the degrade after the content returns,
    so the line is refused as an unknown module is."""
    focus = {"kind": "focus", "client_id": "f1", "t": T, "course": "python", "topic": topic,
             "sub": sub, "strict": False}  # fmt: skip

    result = synced(database, tmp_path, [focus])

    assert result["refused"] == [{"client_id": "f1", "reason": reason}]


def test_a_sync_carrying_nothing_reads_no_content(database, tmp_path):
    """Every slug of the content was read on each sync, and an empty one is
    the app's common case: the read was most of its cost."""
    synced(database, tmp_path, [attempt("c1")])
    client = browsing(database, USER)
    cursor = client.post("/api/knowledge/sync", json={"device": "phone", "records": []}).json()
    sent: list[str] = []
    listen = lambda _c, _r, statement, *_: sent.append(statement)  # noqa: E731
    event.listen(database.engine, "after_cursor_execute", listen)
    try:
        body = {"device": "phone", "records": [], "since": cursor["cursor"]}
        assert client.post("/api/knowledge/sync", json=body).json()["records"] == []
    finally:
        event.remove(database.engine, "after_cursor_execute", listen)

    assert [one for one in sent if "FROM questions" in one or "FROM modules" in one] == []

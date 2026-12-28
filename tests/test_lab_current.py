import sys

import pytest
from helpers import authoring, browsing
from pydantic import ValidationError
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from test_lab_system import (
    CHAIN,
    SINGLE,
    challenge,
    current,
    ended,
    id_of,
    laid,
    practising,
    scenario,
    sent,
    versions,
)
from websockets.sync.client import connect

from climb.broker import create_app as create_broker
from climb.broker.container import LAB_ENTRY
from climb.lab import applying
from climb.lab.challenges import ScenarioStore
from climb.lab.current import LabStore
from climb.lab.open_lab import OPEN_LAB
from climb.lab.scenario import ScenarioType
from climb.lab.table import lab_challenges, lab_parts, labs
from climb.log import whole_log

USER = "u-4f9c2a"
OTHER = "u-b71e03"


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def put(client, part: str, json: dict):
    return client.put(f"/api/labs/{current(client)['id']}/{part}", json=json)


def held(client) -> dict:
    shown = current(client)
    return {each["name"]: each for of in ("workers", "inputs") for each in shown[of]}


def test_an_open_lab_copies_its_scenario(lab, database):
    shown = current(lab)

    system = OPEN_LAB.system.model_dump()
    assert {each["name"]: each["code"] for each in shown["workers"]} == system["workers"]
    names = {each["id"]: each["name"] for of in ("workers", "inputs") for each in shown[of]}
    assert [
        each | {"source": names[each["source"]], "worker": names[each["worker"]]}
        for each in shown["connections"]
    ] == system["connections"]
    assert names[shown["output"]] == system["output"]
    assert {each["name"]: each["text"] for each in shown["inputs"]} == OPEN_LAB.inputs
    assert current(lab) == shown
    with database.connect() as conn:
        assert conn.execute(select(func.count()).select_from(labs)).scalar() == 1


def known(client, *scenarios) -> None:
    """The challenges the store offers from now on."""
    store = ScenarioStore(client.app.state.root)
    kept = [each.id for each in scenarios]
    store.write(
        [challenge(each) for each in scenarios],
        retired=[each for each in store.challenges() if each not in kept],
    )


def create(client, scenario_id: str, client_id: str):
    return client.post("/api/labs", json={"scenario": scenario_id, "client_id": client_id})


def test_labs_from_two_scenarios_are_edited_apart(lab):
    known(lab, scenario())
    free, task = create(lab, "open-lab", "c1").json(), create(lab, "add-one", "c2").json()
    edit = {"draft": "mine", "draft_version": 1}
    path = f"/api/labs/{task['id']}/workers/{id_of(task, 'add')}"
    assert lab.put(path, json=edit).status_code == 200

    assert lab.get(f"/api/labs/{free['id']}").json() == free
    assert lab.get(f"/api/labs/{task['id']}").json()["workers"][0]["draft"] == "mine"
    assert (free["about"]["goal"], task["about"]["goal"]) == (None, "Every sum is right.")
    # a second start of the same scenario keeps the first
    again = create(lab, "add-one", "c3").json()
    assert again["id"] != task["id"] and again["workers"][0]["draft_version"] == 1


def test_a_create_sent_twice_makes_one_lab(lab, database):
    first = create(lab, "open-lab", "c1").json()
    assert create(lab, "open-lab", "c1").json() == first
    assert len(lab.get("/api/labs").json()) == 1

    # another user's page may mint the same id
    with practising(database, OTHER) as other:
        assert create(other, "open-lab", "c1").json()["id"] != first["id"]


def test_an_unknown_scenario_creates_no_lab(lab):
    assert create(lab, "gone", "c1").status_code == 404
    assert lab.get("/api/labs").json() == []


def test_the_lab_last_used_is_listed_first(lab):
    """A request counts as use, and so does the creation."""
    known(lab, scenario())
    task, free = create(lab, "add-one", "c1").json(), create(lab, "open-lab", "c2").json()

    def order() -> list[str]:
        return [each["id"] for each in lab.get("/api/labs").json()]

    assert order() == [free["id"], task["id"]]

    body = {"client_id": "r1", "versions": versions(task)}
    assert lab.post(f"/api/labs/{task['id']}/requests", json=body).status_code == 200
    ended(lab, task["id"])
    assert order() == [task["id"], free["id"]]


def test_a_corrected_goal_reaches_a_lab_and_its_system_stays(lab):
    known(lab, scenario())
    before = create(lab, "add-one", "c1").json()
    known(lab, scenario(CHAIN, goal="Every sum is one more."))

    after = lab.get(f"/api/labs/{before['id']}").json()
    assert after["about"]["goal"] == "Every sum is one more."
    assert after["workers"] == before["workers"]


def test_a_lab_keeps_the_goal_of_a_retired_challenge(lab):
    known(lab, scenario())
    before = create(lab, "add-one", "c1").json()
    known(lab)

    assert create(lab, "add-one", "c2").status_code == 404
    # a create whose answer was lost before the retirement
    assert create(lab, "add-one", "c1").json() == before
    assert lab.get(f"/api/labs/{before['id']}").json() == before
    listed = [each["scenario"]["goal"] for each in lab.get("/api/labs").json()]
    assert listed == ["Every sum is right."]


def test_a_lab_opens_with_its_scenario_missing(lab, database):
    known(lab, scenario())
    before = create(lab, "add-one", "c1").json()
    with database.begin() as conn:
        conn.execute(delete(lab_challenges))

    assert lab.get(f"/api/labs/{before['id']}").json() == before | {"about": None}
    assert [each["scenario"] for each in lab.get("/api/labs").json()] == [None]


def test_a_draft_is_the_author_s_alone(lab, database):
    drafted = challenge(scenario()).model_copy(update={"draft": True})
    ScenarioStore(database).write([drafted], retired=[])

    shown = lab.get("/api/lab/scenarios").json()
    assert [each["id"] for each in shown] == ["open-lab"]
    assert create(lab, "add-one", "c1").status_code == 404

    author = authoring(database, "local")
    author.app.state.dev_user = "local"
    offered = author.get("/api/lab/scenarios").json()
    # the system stays out, whatever the scenario
    assert [set(each) for each in offered] == [
        {"id", "type", "title", "description", "goal", "requirements", "has_cases", "draft"}
        for _ in offered
    ]
    assert [each["id"] for each in offered] == ["add-one", "open-lab"]
    assert [each["draft"] for each in offered] == [True, False]
    about = create(author, "add-one", "c1").json()["about"]
    assert about | {"draft": True} == offered[0]


@pytest.mark.parametrize(
    "wrong",
    [
        {"goal": None},
        {"goal": " "},
        {"type": ScenarioType.OPEN_LAB},
        {"type": ScenarioType.OPEN_LAB, "goal": None, "requirements": ["One is added."]},
        {"inputs": {}},
        {"inputs": {"n": 1, "m": 2}},
    ],
)
def test_a_scenario_with_a_wrong_goal_or_inputs_is_refused(wrong):
    """A goal belongs to a challenge alone, and each input needs a sample."""
    with pytest.raises(ValidationError):
        scenario(**wrong)


def save(client, part: str, draft: str, version: int = 1):
    return put(client, f"workers/{part}", json={"draft": draft, "draft_version": version})


def apply(client, part: str, version: int, over: int = 1):
    """`over` is the revision the page shows."""
    path = f"/api/labs/{current(client)['id']}/workers/{part}/apply"
    return client.post(path, json={"draft_version": version, "worker_revision": over})


def edited(client, part: str, code: str) -> None:
    """The part's code, saved and applied."""
    shown = held(client)[part]
    saved = save(client, part, code, shown["draft_version"]).json()
    assert apply(client, part, saved["version"], shown["worker_revision"]).status_code == 200


def test_an_input_is_typed_as_its_sample_is(lab):
    laid(lab, CHAIN, n=[1])
    assert (held(lab)["n"]["kind"], held(lab)["n"]["text"]) == ("json", "[\n  1\n]")
    laid(lab, CHAIN, n="words")
    assert (held(lab)["n"]["kind"], held(lab)["n"]["text"]) == ("text", "words")


def test_a_request_runs_applied_code_and_leaves_the_other_draft(lab):
    """Two functions were edited, and one of them applied."""
    laid(lab, CHAIN)
    code = "def run(n):\n    return n + 10\n"
    assert save(lab, "a", code).json() == {"version": 2}
    assert save(lab, "b", "def run(n):\n    return 0\n").json() == {"version": 2}
    assert put(lab, "inputs/n", json={"text": "5", "version": 1}).status_code == 200
    applied = apply(lab, "a", 2)

    a, b = held(lab)["a"], held(lab)["b"]
    assert applied.json() == a
    assert (a["code"], a["draft"], a["worker_revision"], a["draft_version"]) == (code, code, 2, 2)
    assert (b["code"], b["worker_revision"]) == (CHAIN.workers["b"], 1) and "return 0" in b["draft"]
    sent(lab)
    assert ended(lab)["output"] == 30


def test_applying_stores_the_inputs_of_the_code(lab):
    laid(lab, SINGLE)
    assert held(lab)["add"]["inputs"] == [
        {"name": "n", "optional": False}, {"name": "by", "optional": True}
    ]  # fmt: skip
    edited(lab, "add", "def run(n, *more, step=1, other):\n    return n\n")

    assert held(lab)["add"]["inputs"] == [
        {"name": "n", "optional": False},
        {"name": "step", "optional": True},
        {"name": "other", "optional": False},
    ]
    sent(lab)
    assert ended(lab)["idle"] == [{"worker": "add", "missing": ["other"], "cause": "add"}]


@pytest.mark.parametrize(
    ("code", "said"),
    [
        ("def run(n):\n    return n\n\ndef oops(:\n", 'File "<add>", line 4'),
        ("import re\n\nre.gone\n\ndef run(n):\n    return n\n", 'File "<add>", line 3'),
        ("x = 1\n", "needs a function called run"),
    ],
)
def test_code_that_cannot_load_is_refused_with_its_line(lab, code, said):
    """The draft stays, and requests run the code from before."""
    laid(lab, SINGLE)
    save(lab, "add", code)
    refused = apply(lab, "add", 2)

    assert refused.status_code == 422 and said in refused.json()["detail"]
    add = held(lab)["add"]
    assert (add["code"], add["draft"], add["worker_revision"]) == (SINGLE.workers["add"], code, 1)
    sent(lab)
    assert ended(lab)["output"] == 4


@pytest.fixture
def full(serve):
    """A broker whose one lab slot is taken."""
    app = create_broker(
        clear=lambda: None, pull=lambda: None, stop=lambda _: None,
        lab_spawn=lambda _: [sys.executable, "-c", LAB_ENTRY],
        lab_slots=1, wait_seconds=0.1,
    )  # fmt: skip
    base = serve(app)
    with connect(base.replace("http", "ws", 1) + "/lab-run") as holding:
        holding.send('{"workers": {}, "limit_ms": 1000}')
        assert "ready" in str(holding.recv())
        yield base


def test_an_apply_that_gets_no_slot_says_so_and_keeps_the_draft(lab, monkeypatch, full):
    laid(lab, SINGLE)
    code = "def run(n):\n    return 0\n"
    save(lab, "add", code)
    monkeypatch.setenv("CLIMB_BROKER", full)
    busy = apply(lab, "add", 2)

    assert busy.status_code == 503 and "The lab is busy." in busy.json()["detail"]
    assert (held(lab)["add"]["draft"], held(lab)["add"]["worker_revision"]) == (code, 1)


def test_an_apply_with_no_sandbox_says_nothing_of_the_server(lab, monkeypatch):
    laid(lab, SINGLE)
    save(lab, "add", "def run(n):\n    return 0\n")
    monkeypatch.setenv("CLIMB_BROKER", "http://127.0.0.1:9")
    failed = apply(lab, "add", 2)
    assert failed.status_code == 503 and "127.0.0.1" not in failed.text


def test_an_apply_of_a_draft_the_page_does_not_show_is_refused(lab):
    laid(lab, SINGLE)
    save(lab, "add", "def run(n):\n    return 0\n")
    assert apply(lab, "add", 1).status_code == 409
    assert held(lab)["add"]["worker_revision"] == 1


def test_an_apply_repeated_after_its_answer_was_lost_changes_nothing(lab):
    laid(lab, SINGLE)
    save(lab, "add", "def run(n):\n    return 0\n")
    first = apply(lab, "add", 2)
    assert first.json()["worker_revision"] == 2 and apply(lab, "add", 2).json() == first.json()


def test_a_draft_typed_while_the_code_loads_is_not_applied(lab, monkeypatch):
    laid(lab, SINGLE)
    save(lab, "add", "def run(n):\n    return 0\n")
    load, root, lab_id = applying.inputs_of, lab.app.state.root, current(lab)["id"]

    async def typed(*given, **where):
        LabStore(root).save_draft(USER, lab_id, "add", "half", 2)
        return await load(*given, **where)

    monkeypatch.setattr(applying, "inputs_of", typed)
    answer = apply(lab, "add", 2).json()
    assert (answer["draft"], answer["draft_version"]) == ("half", 3)
    assert "return 0" in answer["code"]


def test_of_two_devices_applying_at_once_the_first_stands(lab, monkeypatch):
    laid(lab, SINGLE)
    save(lab, "add", "def run(n):\n    return 0\n")
    load, root, lab_id = applying.inputs_of, lab.app.state.root, current(lab)["id"]

    async def other(*given, **where):
        LabStore(root).apply_code(USER, lab_id, "add", "def run(n):\n    return 9\n", [], 1)
        return await load(*given, **where)

    monkeypatch.setattr(applying, "inputs_of", other)
    assert apply(lab, "add", 2).status_code == 409
    assert "return 9" in held(lab)["add"]["code"]


def test_a_draft_from_another_device_does_not_block_a_request(lab):
    lab_id = laid(lab, SINGLE)
    shown = versions(current(lab))
    save(lab, "add", "half")
    path = f"/api/labs/{lab_id}/requests"
    assert lab.post(path, json={"client_id": "c1", "versions": shown}).status_code == 200
    assert ended(lab)["output"] == 4


def test_a_save_from_an_older_version_is_refused(lab):
    """Two devices edited one worker, and the first save stands."""
    laid(lab, CHAIN)
    assert save(lab, "a", "mine").status_code == 200

    assert save(lab, "a", "theirs").status_code == 409
    assert held(lab)["a"]["draft"] == "mine"
    # another part moved on its own
    assert save(lab, "b", "b").status_code == 200


def test_a_save_repeated_after_its_answer_was_lost_changes_nothing(lab):
    laid(lab, SINGLE)
    for _ in range(2):
        assert save(lab, "add", "mine").json() == {"version": 2}


def test_a_request_from_an_older_page_is_refused(lab):
    """It would run code the page does not show."""
    lab_id = laid(lab, SINGLE)
    edited(lab, "add", "def run(n):\n    return 0\n")
    stale = versions(current(lab)) | {"workers": {"add": 1}}

    refused = lab.post(f"/api/labs/{lab_id}/requests", json={"client_id": "c1", "versions": stale})
    assert refused.status_code == 409
    assert lab.get(f"/api/labs/{lab_id}/requests/latest").json() is None


def test_a_part_the_lab_lacks_and_a_null_character_are_refused(lab):
    laid(lab, SINGLE)

    assert save(lab, "gone", "").status_code == 404
    assert apply(lab, "gone", 1).status_code == 404
    assert save(lab, "add", "\0").status_code == 422


def test_another_user_s_lab_reads_as_missing(lab, database):
    mine = current(lab)
    lab_id, ranker = mine["id"], id_of(mine, "ranker")
    other = browsing(database, OTHER)
    edit = {"draft_version": 1, "draft": "mine"}
    send = {"client_id": "c1", "versions": versions(mine)}
    draft = {"draft_version": 1, "worker_revision": 1}

    assert current(other)["id"] != lab_id
    assert other.get(f"/api/labs/{lab_id}").status_code == 404
    assert other.put(f"/api/labs/{lab_id}/workers/{ranker}", json=edit).status_code == 404
    applying = other.post(f"/api/labs/{lab_id}/workers/{ranker}/apply", json=draft)
    assert applying.status_code == 404
    assert other.get(f"/api/labs/{lab_id}/requests/latest").status_code == 404
    assert other.get(f"/api/labs/{lab_id}/workers/{ranker}/revisions").status_code == 404
    assert other.post(f"/api/labs/{lab_id}/requests", json=send).status_code == 404
    assert held(lab)["ranker"]["draft_version"] == 1


def codes(client, worker: str) -> list[tuple[int, str]]:
    path = f"/api/labs/{current(client)['id']}/workers/{worker}/revisions"
    return [(each["revision"], each["code"]) for each in client.get(path).json()]


def test_a_new_lab_lists_its_first_code_as_each_worker_s_first_revision(lab):
    shown = current(lab)
    for name, code in OPEN_LAB.system.workers.items():
        assert codes(lab, id_of(shown, name)) == [(1, code)]
    lab_id = current(lab)["id"]
    assert lab.get(f"/api/labs/{lab_id}/workers/missing/revisions").status_code == 404


def test_each_code_applied_is_one_revision_whether_it_ran_or_not(lab):
    """The same code again is the revision it was, and the other worker keeps
    its own."""
    laid(lab, CHAIN)
    first = held(lab)["a"]["code"]
    second, third = (f"def run(n):\n    return n + {by}\n" for by in (10, 20))
    for code, revision in ((second, 2), (third, 3), (first, 1), (third, 3)):
        edited(lab, "a", code)
        assert held(lab)["a"]["worker_revision"] == revision
    assert codes(lab, "a") == [(1, first), (2, second), (3, third)]
    assert [number for number, _ in codes(lab, "b")] == [1]
    assert held(lab)["b"]["worker_revision"] == 1


def test_a_request_names_the_revision_of_each_worker(lab, database):
    """An apply after it changes neither the record nor the other worker."""
    laid(lab, CHAIN)
    edited(lab, "a", "def run(n):\n    return n + 10\n")
    sent(lab)
    ran = ended(lab)
    edited(lab, "a", "def run(n):\n    return n + 20\n")
    assert ended(lab) == ran and ran["output"] == 26
    latest = whole_log(database, USER).lab_revisions[-1]
    assert {each.id: each.worker_revision for each in latest.workers} == {"a": 2, "b": 1}


def test_an_apply_over_a_revision_the_page_does_not_show_is_refused(lab):
    laid(lab, SINGLE)
    edited(lab, "add", "def run(n):\n    return 0\n")
    save(lab, "add", "def run(n):\n    return 9\n", 2)
    assert apply(lab, "add", 3, over=1).status_code == 409
    assert held(lab)["add"]["worker_revision"] == 2


def test_a_worker_s_revision_is_one_it_has(lab, database):
    laid(lab, CHAIN)
    wrong = "UPDATE lab_workers SET worker_revision = 7 WHERE id = 'a'"
    with pytest.raises(IntegrityError, match="worker_revision_fkey"), database.begin() as conn:
        conn.execute(text(wrong))


def renamed(database, lab_id: str, part_id: str, name: str) -> None:
    named = (lab_parts.c.lab_id == lab_id) & (lab_parts.c.id == part_id)
    with database.begin() as conn:
        conn.execute(update(lab_parts).where(named).values(name=name))


def test_a_renamed_worker_keeps_its_connections_versions_and_requests(lab, database):
    before = current(lab)
    splitter = id_of(before, "splitter")
    sent(lab, "c1")
    ran = ended(lab)
    renamed(database, before["id"], splitter, "by_heading")

    after = current(lab)
    assert id_of(after, "by_heading") == splitter
    assert after["connections"] == before["connections"]
    assert codes(lab, splitter) == [(1, OPEN_LAB.system.workers["splitter"])]
    # the record keeps the name the request ran under
    held = lab.get(f"/api/labs/{before['id']}/requests/latest").json()
    assert held == ran and held["system"]["names"][splitter] == "splitter"

    sent(lab, "c2")
    again = ended(lab)
    assert (again["output"], again["system"]["names"][splitter]) == (ran["output"], "by_heading")
    assert again["revision"] != ran["revision"]


def test_the_first_name_again_is_the_first_revision_again(lab, database):
    lab_id = laid(lab, CHAIN)
    revisions = []
    for turn, name in enumerate(["a", "other", "a"]):
        renamed(database, lab_id, "a", name)
        sent(lab, f"c{turn}")
        revisions.append(ended(lab)["revision"])
    assert revisions[0] == revisions[2] != revisions[1]


def test_two_parts_of_a_lab_never_share_a_name(lab, database):
    lab_id = laid(lab, CHAIN)
    with pytest.raises(IntegrityError, match="lab_parts_name_idx"):
        renamed(database, lab_id, "a", "n")


@pytest.mark.parametrize("end", ["source", "worker"])
def test_a_connection_to_a_missing_part_is_refused_by_the_store(lab, database, end):
    laid(lab, CHAIN)
    with pytest.raises(IntegrityError, match="lab_connections"), database.begin() as conn:
        conn.execute(text(f"UPDATE lab_connections SET {end} = 'gone' WHERE worker = 'b'"))


def placed(client, lab_id: str, parts: dict[str, tuple[int, int]], answer=None, **body):
    def place(at):
        return {"x": at[0], "y": at[1]}

    asked = {"parts": {part: place(at) for part, at in parts.items()}, **body}
    if answer:
        asked["answer"] = place(answer)
    return client.put(f"/api/labs/{lab_id}/places", json=asked)


def test_a_new_lab_is_placed_once(lab, database):
    """Two devices open it at once, and the second reads the first's places."""
    before = current(lab)
    assert before["places"] == {"parts": {}, "answer": None}
    ids = [each["id"] for each in (*before["inputs"], *before["workers"])]
    first = placed(lab, before["id"], {each: (1, 2) for each in ids}, (9, 2), unplaced_only=True)
    second = placed(lab, before["id"], {each: (5, 5) for each in ids}, (5, 5), unplaced_only=True)

    held = current(lab)["places"]
    assert first.json() == second.json() == held
    assert held == {"parts": {each: {"x": 1, "y": 2} for each in ids}, "answer": {"x": 9, "y": 2}}


def test_two_devices_moving_parts_keep_both_and_the_last_move_of_one_part(lab):
    lab_id = laid(lab, CHAIN)
    placed(lab, lab_id, {"n": (0, 0), "a": (5, 0), "b": (9, 0)}, (14, 0))
    placed(lab, lab_id, {"a": (5, 3)})
    placed(lab, lab_id, {"b": (9, -3)})
    placed(lab, lab_id, {"a": (6, 4)})

    held = current(lab)["places"]
    assert [(each["x"], each["y"]) for each in held["parts"].values()].count((0, 0)) == 1
    assert held["parts"]["a"] == {"x": 6, "y": 4} and held["parts"]["b"] == {"x": 9, "y": -3}
    assert held["answer"] == {"x": 14, "y": 0}


def test_a_move_neither_blocks_a_request_nor_makes_a_revision(lab):
    lab_id = laid(lab, SINGLE)
    shown = versions(current(lab))
    path = f"/api/labs/{lab_id}/requests"
    lab.post(path, json={"client_id": "c1", "versions": shown})
    first = ended(lab)
    placed(lab, lab_id, {"add": (3, 3)}, (8, 8))

    assert lab.post(path, json={"client_id": "c2", "versions": shown}).status_code == 200
    assert ended(lab)["revision"] == first["revision"]


def test_a_move_of_a_missing_part_saves_none_of_its_places(lab, database):
    lab_id = laid(lab, SINGLE)
    assert placed(lab, lab_id, {"add": (1, 1), "gone": (2, 2)}).status_code == 404
    assert placed(browsing(database, OTHER), lab_id, {"add": (1, 1)}).status_code == 404
    assert placed(lab, lab_id, {"add": (10_001, 1)}).status_code == 422
    assert current(lab)["places"]["parts"] == {}


def rename(client, part_id: str, name: str):
    return put(client, f"workers/{part_id}/name", {"name": name})


def test_a_rename_changes_the_name_alone(lab):
    """The next request runs under the new name."""
    lab_id = laid(lab, CHAIN)
    sent(lab)
    ended(lab, lab_id)
    before = current(lab)

    assert rename(lab, "a", " by_heading ").json() == {"name": "by_heading"}
    renamed = [
        each | {"name": "by_heading"} if each["id"] == "a" else each for each in before["workers"]
    ]
    assert current(lab) == before | {"workers": renamed}

    sent(lab, "c2")
    latest = ended(lab, lab_id)
    assert latest["output"] == 8 and latest["system"]["names"]["a"] == "by_heading"
    assert codes(lab, "a") == [(1, CHAIN.workers["a"])]


@pytest.mark.parametrize(
    ("name", "said"),
    [
        ("b", "already has a part called b"),
        ("n", "already has a part called n"),
        ("by heading", "letters, digits and underscores"),
        ("2nd", "cannot start with a digit"),
        ("", "letters, digits and underscores"),
        ("a\0", "letters, digits and underscores"),
        ("class", "a word of Python"),
        ("a" * 65, "at most 64 characters"),
    ],
)
def test_a_name_that_cannot_be_used_is_refused(lab, name: str, said: str):
    laid(lab, CHAIN)

    refused = rename(lab, "a", name)
    assert refused.status_code == 422 and said in refused.json()["detail"]
    assert "a" in held(lab)
    assert rename(lab, "a", "a").status_code == 200


def test_a_rename_reaches_the_user_s_own_functions_alone(lab, database):
    lab_id = laid(lab, SINGLE)

    assert rename(lab, "n", "m").status_code == rename(lab, "gone", "m").status_code == 404
    other = browsing(database, OTHER)
    taken = other.put(f"/api/labs/{lab_id}/workers/add/name", json={"name": "m"})
    assert taken.status_code == 404


def test_a_request_from_a_page_showing_an_older_name_is_refused(lab):
    lab_id = laid(lab, SINGLE)
    shown = versions(current(lab))
    rename(lab, "add", "plus")

    refused = lab.post(f"/api/labs/{lab_id}/requests", json={"client_id": "c1", "versions": shown})
    assert refused.status_code == 409

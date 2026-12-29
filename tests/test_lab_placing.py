import pytest
from test_lab_connecting import change, lines, save
from test_lab_current import OTHER, USER
from test_lab_system import (
    ADD,
    BRANCHES,
    CHAIN,
    SINGLE,
    built,
    current,
    ended,
    laid,
    practising,
    sent,
)

from climb.lab import current as reading
from climb.lab.current import LabStore
from climb.lab.placing import RemovedWorkers, _free, _parameter, removed
from climb.log import whole_log


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def call(client, path: str = "", lab_id: str | None = None, **body):
    return client.post(f"/api/labs/{lab_id or current(client)['id']}/workers{path}", json=body)


def place(client, part_id: str = "new", source: str | None = None, **more):
    return call(client, id=part_id, place={"x": 4, "y": -2}, source=source, **more)


def remove(client, *workers: str, **more):
    return call(client, "/remove", workers=workers, **more)


def restore(client, *workers: str, **more):
    return call(client, "/restore", workers=workers, **more)


def worker(client, part_id: str = "new"):
    return next((each for each in current(client)["workers"] if each["id"] == part_id), None)


def test_a_function_is_placed_with_its_line_and_passes_the_value_on(lab):
    laid(lab, SINGLE)
    answered = place(lab, source="add")
    assert answered.status_code == 200 and answered.json() == {
        each: held for each, held in current(lab).items() if each != "about"
    }
    code = "def run(add):\n    return add\n"
    assert worker(lab) == {
        "id": "new", "name": "function", "code": code, "worker_revision": 1, "draft": code,
        "draft_version": 1, "inputs": [{"name": "add", "optional": False}],
    }  # fmt: skip
    assert current(lab)["places"]["parts"]["new"] == {"x": 4, "y": -2}
    assert lines(lab) == {"n > add.n", "add > new.add"}

    save(lab, answer={"old": "add", "new": "new"})
    assert sent(lab).status_code == 200 and ended(lab)["output"] == 4


def test_a_function_placed_alone_takes_a_value_and_a_free_name(lab):
    laid(lab, SINGLE)
    for each in ("one", "two", "three"):
        place(lab, each)
    remove(lab, "two")
    place(lab, "four")
    assert worker(lab, "one")["code"] == "def run(value):\n    return value\n"
    names = [each["name"] for each in current(lab)["workers"]]
    assert names == ["add", "function", "function_3", "function_2"]
    assert _free({"function_2"}) == "function"


def test_a_source_python_cannot_name_gives_the_input_another_name():
    assert [_parameter(each) for each in ("splitter", "two words", "class")] == [
        "splitter", "value", "value",
    ]  # fmt: skip


def test_a_repeated_save_changes_nothing(lab):
    laid(lab, SINGLE)
    place(lab, source="n")
    shown = current(lab)
    assert place(lab, source="n").json()["workers"] == shown["workers"]
    remove(lab, "new")
    gone = current(lab)
    assert place(lab, source="n").status_code == remove(lab, "new").status_code == 200
    assert current(lab) == gone
    for _ in range(2):
        restore(lab, "new", connections=shown["connections"])
    assert current(lab) == shown


def test_a_line_from_a_part_that_is_gone_places_nothing(lab):
    laid(lab, SINGLE)
    assert place(lab, source="gone").status_code == 409
    assert worker(lab) is None


def test_a_lab_holds_32_functions(lab):
    laid(lab, built({f"w{at}": ADD for at in range(31)}, output=None))
    assert place(lab, "last").status_code == 200
    refused = place(lab, "more")
    assert (refused.status_code, refused.json()["detail"]) == (
        422, "A lab holds at most 32 functions.",
    )  # fmt: skip
    # a removed one leaves room, and needs it again to come back
    remove(lab, "last")
    assert place(lab, "more").status_code == 200
    assert restore(lab, "last").status_code == 422


def test_a_removed_function_comes_back_with_its_code_and_lines(lab):
    laid(lab, CHAIN)
    edit = {"draft": "def run(n):\n    return 0\n", "draft_version": 1}
    lab.put(f"/api/labs/{current(lab)['id']}/workers/b", json=edit)
    before = current(lab)

    assert remove(lab, "b").status_code == 200
    after = current(lab)
    assert [each["id"] for each in after["workers"]] == ["a"]
    assert (lines(lab), after["output"]) == ({"n > a.n"}, None)
    assert "b" not in after["places"]["parts"]
    restore(lab, "b", connections=before["connections"], answer="b")
    assert current(lab)["workers"] == before["workers"]
    assert (lines(lab), current(lab)["output"]) == ({"n > a.n", "a > b.n"}, "b")


def test_a_removed_function_keeps_its_revisions(lab, database):
    laid(lab, SINGLE)
    place(lab)
    path = f"/api/labs/{current(lab)['id']}/workers/new"
    lab.put(path, json={"draft": "def run():\n    return 1\n", "draft_version": 1})
    applied = lab.post(f"{path}/apply", json={"draft_version": 2, "worker_revision": 1})
    assert applied.json()["worker_revision"] == 2
    listed = lab.get(f"{path}/revisions").json()
    assert [each["revision"] for each in listed] == [1, 2]

    remove(lab, "new")
    kept = [each for each in whole_log(database, USER).lab_worker_revisions if each.worker == "new"]
    assert [each.code for each in kept] == [each["code"] for each in listed]
    restore(lab, "new")
    assert worker(lab) == applied.json()
    assert lab.get(f"{path}/revisions").json() == listed


def test_a_return_leaves_what_another_device_connected_meanwhile(lab):
    laid(lab, CHAIN)
    had = current(lab)["connections"]
    remove(lab, "a")
    save(lab, change("b.n", None, "n"), answer={"old": "b", "new": None})
    restore(lab, "a", connections=had, answer="a")
    assert (lines(lab), current(lab)["output"]) == ({"n > a.n", "n > b.n"}, "a")


def test_a_return_is_refused_where_its_name_is_taken_or_its_lines_loop(lab):
    laid(lab, CHAIN)
    remove(lab, "a")
    lab_id = current(lab)["id"]
    lab.put(f"/api/labs/{lab_id}/workers/b/name", json={"name": "a"})
    refused = restore(lab, "a")
    assert (refused.status_code, refused.json()["detail"]) == (
        422, "The lab already has a part called a.",
    )  # fmt: skip
    lab.put(f"/api/labs/{lab_id}/workers/b/name", json={"name": "b"})
    ends = (("a", "b"), ("b", "a"))
    loop = [{"source": source, "worker": to, "input": "n"} for source, to in ends]
    assert "loop" in restore(lab, "a", connections=loop).json()["detail"]
    assert worker(lab, "a") is None


def test_a_request_finishes_with_a_function_removed_meanwhile(lab):
    laid(lab, CHAIN)
    assert sent(lab).json()["state"] == "running"
    remove(lab, "b")
    done = ended(lab)
    assert (done["state"], done["output"]) == ("finished", 8)
    assert "b" in done["system"]["workers"]


def test_only_a_function_of_the_users_own_lab_is_removed(lab, database):
    laid(lab, SINGLE)
    lab_id = current(lab)["id"]
    assert remove(lab, "n").status_code == 404
    assert restore(lab, "n").status_code == 404
    with practising(database, OTHER) as other:
        assert remove(other, "add", lab_id=lab_id).status_code == 404
        assert restore(other, "add", lab_id=lab_id).status_code == 404
        body = {"id": "new", "place": {"x": 0, "y": 0}}
        assert call(other, lab_id=lab_id, **body).status_code == 404
    assert worker(lab, "add") is not None


def test_functions_removed_together_come_back_with_the_lines_between_them(lab):
    laid(lab, BRANCHES)
    assert sent(lab).status_code == 200
    before, first = current(lab), ended(lab)

    remove(lab, "a", "join")
    assert (lines(lab), current(lab)["output"]) == ({"n > b.n"}, None)
    restore(lab, "a", "join", connections=before["connections"], answer="join")
    assert lines(lab) == {"n > a.n", "n > b.n", "a > join.left", "b > join.right"}
    # the system it was before, which a later request runs as the same revision
    sent(lab, "c2")
    again = ended(lab)
    assert again["id"] != first["id"] and again["revision"] == first["revision"]


def test_functions_go_and_come_back_all_or_none(lab):
    laid(lab, BRANCHES)
    assert remove(lab, "a", "n").status_code == 404
    assert len(current(lab)["workers"]) == 3
    remove(lab, "a", "b")
    lab.put(f"/api/labs/{current(lab)['id']}/workers/join/name", json={"name": "b"})
    assert restore(lab, "a", "b").status_code == 422
    assert [each["id"] for each in current(lab)["workers"]] == ["join"]


def test_two_removed_functions_of_one_name_do_not_come_back_together(lab):
    laid(lab, SINGLE)
    place(lab, "one")
    remove(lab, "one")
    place(lab, "two")
    remove(lab, "two")
    refused = restore(lab, "one", "two").json()["detail"]
    assert refused == "The lab already has a part called function."


def test_a_function_is_inserted_into_a_line_and_taken_out_again(lab):
    laid(lab, CHAIN)
    had = current(lab)["connections"]
    into = {"inputs": [change("b.n", "a", "new")]}
    out = {"inputs": [change("b.n", "new", "a")]}
    for _ in range(2):
        assert place(lab, source="a", changes=into).status_code == 200
    inserted = {"n > a.n", "a > new.a", "new > b.n"}
    assert lines(lab) == inserted
    assert sent(lab).status_code == 200 and ended(lab)["output"] == 8

    between = current(lab)["connections"]
    for _ in range(2):
        assert remove(lab, "new", changes=out).status_code == 200
    assert current(lab)["connections"] == had
    for _ in range(2):
        assert restore(lab, "new", connections=between, changes=into).status_code == 200
    assert lines(lab) == inserted


def test_a_function_is_inserted_before_the_answer(lab):
    laid(lab, SINGLE)
    into = {"answer": {"old": "add", "new": "new"}}
    assert place(lab, source="add", changes=into).json()["output"] == "new"
    remove(lab, "new", changes={"answer": {"old": "new", "new": "add"}})
    assert current(lab)["output"] == "add"
    assert restore(lab, "new", answer="new", changes=into).json()["output"] == "new"


def test_a_line_changed_since_takes_no_function_and_gives_none_back(lab):
    laid(lab, CHAIN)
    into = {"inputs": [change("b.n", "a", "new")]}
    save(lab, change("b.n", "a", "n"))
    assert place(lab, source="a", changes=into).status_code == 409
    assert worker(lab) is None
    save(lab, change("b.n", "n", "a"))
    place(lab, source="a", changes=into)
    save(lab, change("b.n", "new", "n"))
    assert remove(lab, "new", changes={"inputs": [change("b.n", "new", "a")]}).status_code == 409
    assert worker(lab) is not None
    remove(lab, "new")
    assert restore(lab, "new", changes=into).status_code == 409
    assert worker(lab) is None


def test_a_lab_read_during_a_removal_is_the_lab_before_it(lab, monkeypatch):
    """The answer names no function the list leaves out."""
    lab_id = laid(lab, SINGLE)
    before, store, workers = current(lab), LabStore(lab.app.state.root), reading._workers

    def late(conn, of):
        monkeypatch.setattr(reading, "_workers", workers)
        removed(store, USER, lab_id, RemovedWorkers(workers=[before["output"]]))
        return workers(conn, of)

    monkeypatch.setattr(reading, "_workers", late)
    during = store.get(USER, lab_id)
    assert during.output in {each.id for each in during.workers}
    assert store.get(USER, lab_id).output is None

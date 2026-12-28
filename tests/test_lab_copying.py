import pytest
from test_lab_connecting import change, lines
from test_lab_current import OTHER, USER
from test_lab_placing import call, place, remove, restore, worker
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

from climb.lab.copying import _next
from climb.log import whole_log


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def copy(client, *pairs: str, lab_id: str | None = None, **more):
    """Each pair is `original > copy`."""
    split = [each.split(" > ") for each in pairs]
    copies = [
        {"id": new, "of": of, "place": {"x": at, "y": 9}} for at, (of, new) in enumerate(split)
    ]
    return call(client, "/copy", lab_id=lab_id, copies=copies, **more)


def revisions(client, part_id: str):
    path = f"/api/labs/{current(client)['id']}/workers/{part_id}/revisions"
    return client.get(path).json()


def test_a_copy_has_the_code_and_the_draft_and_remembers_its_revision(lab, database):
    laid(lab, SINGLE)
    path = f"/api/labs/{current(lab)['id']}/workers/add"
    second, typed = "def run(n):\n    return 2\n", "def run(n):\n    return 3"
    lab.put(path, json={"draft": second, "draft_version": 1})
    lab.post(f"{path}/apply", json={"draft_version": 2, "worker_revision": 1})
    lab.put(path, json={"draft": typed, "draft_version": 2})

    assert copy(lab, "add > new").status_code == 200
    assert worker(lab) == {
        "id": "new", "name": "add_2", "code": second, "worker_revision": 1, "draft": typed,
        "draft_version": 1, "inputs": [{"name": "n", "optional": False}],
    }  # fmt: skip
    assert current(lab)["places"]["parts"]["new"] == {"x": 0, "y": 9}
    assert lines(lab) == {"n > add.n"}
    [first] = revisions(lab, "new")
    assert first["copied"] == {"worker": "add", "revision": 2}
    assert [each["copied"] for each in revisions(lab, "add")] == [None, None]

    # kept for a copy since removed, whose original changed or went
    remove(lab, "add", "new")
    exported = whole_log(database, USER).lab_worker_revisions
    [kept] = [each.copied for each in exported if each.worker == "new"]
    assert kept is not None and (kept.worker, kept.revision) == ("add", 2)


def test_a_changed_copy_leaves_the_original(lab):
    laid(lab, SINGLE)
    before = worker(lab, "add")
    copy(lab, "add > new")
    path = f"/api/labs/{current(lab)['id']}/workers/new"
    lab.put(path, json={"draft": "def run():\n    return 0\n", "draft_version": 1})
    lab.post(f"{path}/apply", json={"draft_version": 2, "worker_revision": 1})
    assert worker(lab, "add") == before
    assert [each["copied"] is None for each in revisions(lab, "new")] == [False, True]


def test_copies_have_the_lines_between_them_alone(lab):
    laid(lab, BRANCHES)
    had = lines(lab)
    assert copy(lab, "a > a2", "join > join2").status_code == 200
    assert lines(lab) == had | {"a2 > join2.left"}
    assert current(lab)["output"] == "join"
    assert sent(lab).status_code == 200 and ended(lab)["state"] == "finished"

    shown = current(lab)
    remove(lab, "a2", "join2")
    assert lines(lab) == had
    restore(lab, "a2", "join2", connections=shown["connections"])
    assert current(lab) | {"clock": 0} == shown | {"clock": 0}


def test_a_repeated_copy_adds_nothing(lab):
    laid(lab, CHAIN)
    copy(lab, "a > a2", "b > b2")
    shown = current(lab)
    assert copy(lab, "a > a2", "b > b2").status_code == 200
    assert current(lab) == shown
    remove(lab, "a2", "b2")
    gone = current(lab)
    assert copy(lab, "a > a2", "b > b2").status_code == 200
    assert current(lab) == gone


def test_copies_past_32_functions_are_refused_together(lab):
    laid(lab, built({f"w{at}": ADD for at in range(31)}, output=None))
    refused = copy(lab, "w0 > one", "w1 > two")
    assert (refused.status_code, refused.json()["detail"]) == (
        422, "A lab holds at most 32 functions.",
    )  # fmt: skip
    assert len(current(lab)["workers"]) == 31
    assert copy(lab, "w0 > one").status_code == 200


def test_a_removed_original_is_not_copied(lab):
    laid(lab, CHAIN)
    remove(lab, "b")
    refused = copy(lab, "a > a2", "b > b2")
    assert (refused.status_code, refused.json()["detail"]) == (
        409, "A function to copy was removed on another device.",
    )  # fmt: skip
    # an input is no function either
    assert copy(lab, "n > n2").status_code == 409
    assert [each["id"] for each in current(lab)["workers"]] == ["a"]


def test_a_copy_is_inserted_into_a_line_with_its_save(lab):
    laid(lab, CHAIN)
    into = {"inputs": [change("b.n", "a", "new"), change("new.n", None, "a")]}
    assert copy(lab, "a > new", changes=into).status_code == 200
    assert lines(lab) == {"n > a.n", "a > new.n", "new > b.n"}
    # another device changed that line since
    late = {"inputs": [change("b.n", "a", "more"), change("more.n", None, "a")]}
    assert copy(lab, "a > more", changes=late).status_code == 409
    assert worker(lab, "more") is None


def test_a_function_is_copied_once_in_a_save(lab):
    laid(lab, CHAIN)
    assert copy(lab, "a > one", "a > two").status_code == 422
    assert copy(lab, "a > one", "b > one").status_code == 422
    assert copy(lab).status_code == 422


def test_only_the_users_own_lab_takes_copies(lab, database):
    laid(lab, SINGLE)
    with practising(database, OTHER) as other:
        assert copy(other, "add > new", lab_id=current(lab)["id"]).status_code == 404


def test_a_placed_function_is_copied_under_the_next_name(lab):
    laid(lab, SINGLE)
    place(lab)
    copy(lab, "new > one")
    copy(lab, "one > two")
    copy(lab, "new > three")
    assert [worker(lab, each)["name"] for each in ("one", "two", "three")] == [
        "function_2", "function_3", "function_4",
    ]  # fmt: skip


def test_the_next_name_is_free_and_fits():
    assert _next("a", {"a", "a_2", "a_4"}) == "a_3"
    assert _next("step_5", {"step_5", "step"}) == "step_6"
    assert _next("a" * 64, set()) == "a" * 62 + "_2"
    assert _next("_2", set()) == "_2_2"

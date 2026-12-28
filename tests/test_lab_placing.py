import pytest
from test_lab_connecting import change, lines, save
from test_lab_current import OTHER, USER
from test_lab_system import ADD, CHAIN, SINGLE, built, current, ended, laid, practising, sent

from climb.lab.placing import _free, _parameter


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def call(client, method: str, path: str = "", lab_id: str | None = None, **body):
    lab_id = lab_id or current(client)["id"]
    json = {"json": body} if method == "POST" else {}
    return client.request(method, f"/api/labs/{lab_id}/workers{path}", **json)


def place(client, part_id: str = "new", source: str | None = None, **more):
    return call(client, "POST", id=part_id, place={"x": 4, "y": -2}, source=source, **more)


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
        "id": "new", "name": "function", "code": code, "version": 1, "draft": code,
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
    call(lab, "DELETE", "/two")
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
    call(lab, "DELETE", "/new")
    gone = current(lab)
    assert place(lab, source="n").status_code == call(lab, "DELETE", "/new").status_code == 200
    assert current(lab) == gone
    for _ in range(2):
        call(lab, "POST", "/new/restore", connections=shown["connections"])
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
    call(lab, "DELETE", "/last")
    assert place(lab, "more").status_code == 200
    assert call(lab, "POST", "/last/restore").status_code == 422


def test_a_removed_function_comes_back_with_its_code_and_lines(lab):
    laid(lab, CHAIN)
    edit = {"draft": "def run(n):\n    return 0\n", "draft_version": 1}
    lab.put(f"/api/labs/{current(lab)['id']}/workers/b", json=edit)
    before = current(lab)

    assert call(lab, "DELETE", "/b").status_code == 200
    after = current(lab)
    assert [each["id"] for each in after["workers"]] == ["a"]
    assert (lines(lab), after["output"]) == ({"n > a.n"}, None)
    assert "b" not in after["places"]["parts"]
    call(lab, "POST", "/b/restore", connections=before["connections"], answers=True)
    assert current(lab)["workers"] == before["workers"]
    assert (lines(lab), current(lab)["output"]) == ({"n > a.n", "a > b.n"}, "b")


def test_a_return_leaves_what_another_device_connected_meanwhile(lab):
    laid(lab, CHAIN)
    had = current(lab)["connections"]
    call(lab, "DELETE", "/a")
    save(lab, change("b.n", None, "n"), answer={"old": "b", "new": None})
    call(lab, "POST", "/a/restore", connections=had, answers=True)
    assert (lines(lab), current(lab)["output"]) == ({"n > a.n", "n > b.n"}, "a")


def test_a_return_is_refused_where_its_name_is_taken_or_its_lines_loop(lab):
    laid(lab, CHAIN)
    call(lab, "DELETE", "/a")
    lab_id = current(lab)["id"]
    lab.put(f"/api/labs/{lab_id}/workers/b/name", json={"name": "a"})
    refused = call(lab, "POST", "/a/restore")
    assert (refused.status_code, refused.json()["detail"]) == (
        422, "The lab already has a part called a.",
    )  # fmt: skip
    lab.put(f"/api/labs/{lab_id}/workers/b/name", json={"name": "b"})
    ends = (("a", "b"), ("b", "a"))
    loop = [{"source": source, "worker": to, "input": "n"} for source, to in ends]
    assert "loop" in call(lab, "POST", "/a/restore", connections=loop).json()["detail"]
    assert worker(lab, "a") is None


def test_a_request_finishes_with_a_function_removed_meanwhile(lab):
    laid(lab, CHAIN)
    assert sent(lab).json()["state"] == "running"
    call(lab, "DELETE", "/b")
    done = ended(lab)
    assert (done["state"], done["output"]) == ("finished", 8)
    assert "b" in done["system"]["workers"]


def test_only_a_function_of_the_users_own_lab_is_removed(lab, database):
    laid(lab, SINGLE)
    lab_id = current(lab)["id"]
    assert call(lab, "DELETE", "/n").status_code == 404
    assert call(lab, "POST", "/n/restore").status_code == 404
    with practising(database, OTHER) as other:
        assert call(other, "DELETE", "/add", lab_id=lab_id).status_code == 404
        assert call(other, "POST", "/add/restore", lab_id=lab_id).status_code == 404
        body = {"id": "new", "place": {"x": 0, "y": 0}}
        assert call(other, "POST", lab_id=lab_id, **body).status_code == 404
    assert worker(lab, "add") is not None

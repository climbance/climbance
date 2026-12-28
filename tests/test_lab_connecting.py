import pytest
from helpers import browsing
from test_lab_current import OTHER, USER
from test_lab_system import (
    ADD,
    CHAIN,
    DOUBLE,
    SINGLE,
    built,
    current,
    ended,
    laid,
    practising,
    sent,
    versions,
)


@pytest.fixture
def lab(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        yield client


def change(end: str, old: str | None, new: str | None) -> dict[str, str | None]:
    """Of one input, written `worker.input`."""
    worker, name = end.split(".")
    return {"worker": worker, "input": name, "old": old, "new": new}


def save(client, *inputs: dict[str, str | None], answer=None, lab_id: str | None = None):
    body = {"inputs": inputs, "answer": answer}
    return client.put(f"/api/labs/{lab_id or current(client)['id']}/connections", json=body)


def lines(client) -> set[str]:
    held = current(client)
    return {f"{each['source']} > {each['worker']}.{each['input']}" for each in held["connections"]}


PAIR = built({"a": ADD, "b": DOUBLE}, "n > a.n", "n > b.n", output="a")


def test_a_line_is_made_replaced_moved_and_deleted(lab):
    laid(lab, PAIR)
    saved = save(lab, change("a.by", None, "b"))
    assert saved.status_code == 200
    assert lines(lab) == {"n > a.n", "n > b.n", "b > a.by"}
    assert saved.json() == {of: current(lab)[of] for of in ("connections", "output")}
    save(lab, change("a.by", "b", "n"))
    assert lines(lab) == {"n > a.n", "n > b.n", "n > a.by"}
    save(lab, change("a.by", "n", None), change("a.n", "n", "b"))
    assert lines(lab) == {"b > a.n", "n > b.n"}
    save(lab, change("b.n", "n", None))
    assert lines(lab) == {"b > a.n"}


def test_the_answer_comes_from_a_function_or_from_none(lab):
    laid(lab, PAIR)
    assert save(lab, answer={"old": "a", "new": "b"}).json()["output"] == "b"
    assert sent(lab).status_code == 200 and ended(lab)["output"] == 6
    assert save(lab, answer={"old": "a", "new": None}).status_code == 409
    assert save(lab, answer={"old": "b", "new": None}).json()["output"] is None
    refused = save(lab, answer={"old": None, "new": "n"})
    assert (refused.status_code, refused.json()["detail"]) == (
        422,
        "The answer comes from a function.",
    )


def test_two_devices_changing_different_inputs_keep_both(lab):
    laid(lab, PAIR)
    save(lab, change("a.by", None, "n"))
    save(lab, change("b.n", "n", None))
    assert lines(lab) == {"n > a.n", "n > a.by"}


def test_a_change_from_another_source_than_the_lab_holds_saves_nothing(lab):
    laid(lab, PAIR)
    save(lab, change("a.n", "n", "b"))

    refused = save(lab, change("a.by", None, "n"), change("a.n", "n", None))
    assert refused.status_code == 409
    assert lines(lab) == {"b > a.n", "n > b.n"}


def test_a_save_repeated_after_its_answer_was_lost_changes_nothing(lab):
    laid(lab, PAIR)
    move = change("a.n", "n", None), change("a.by", None, "n")
    first = save(lab, *move)
    again = save(lab, *move)
    assert again.status_code == 200 and again.json() == first.json()


def test_a_line_that_closes_a_loop_is_refused_by_its_functions(lab):
    laid(lab, PAIR)
    save(lab, change("a.by", None, "b"))

    refused = save(lab, change("b.n", "n", "a"))
    assert refused.status_code == 422
    assert refused.json()["detail"].startswith("The connections form a loop: ")
    assert "n > b.n" in lines(lab)
    # moved in one save, the two lines change places without a loop between
    swapped = save(lab, change("a.by", "b", None), change("b.n", "n", "a"))
    assert swapped.status_code == 200


def test_a_line_to_an_input_the_code_lacks_is_kept_deleted_and_brought_back(lab):
    """Undo brings a deleted one back. A loop through it is no loop."""
    laid(lab, built({"a": ADD, "b": DOUBLE}, "n > a.n", "a > b.n", "b > a.old", output="b"))
    assert save(lab, change("a.old", "b", None)).status_code == 200
    assert save(lab, change("a.old", None, "b")).status_code == 200
    assert sent(lab).status_code == 200 and ended(lab)["output"] == 8


def test_a_loop_that_applied_code_closed_can_be_repaired(lab):
    laid(lab, built({"a": ADD, "b": ADD}, "a > b.n", "b > a.n", "n > a.by", output="b"))
    assert sent(lab).status_code == 422
    assert save(lab, change("a.by", "n", None)).status_code == 200
    assert save(lab, change("a.n", "b", "n")).status_code == 200
    assert sent(lab).status_code == 200


def test_a_request_from_a_page_showing_older_connections_is_refused(lab):
    lab_id = laid(lab, PAIR)
    shown = versions(current(lab))
    # the order the page lists them in says nothing
    turned = shown | {"connections": shown["connections"][::-1]}
    path = f"/api/labs/{lab_id}/requests"
    assert lab.post(path, json={"client_id": "c1", "versions": turned}).status_code == 200
    ended(lab)

    save(lab, change("b.n", "n", None))
    assert lab.post(path, json={"client_id": "c2", "versions": shown}).status_code == 409
    newer = versions(current(lab))
    save(lab, answer={"old": "a", "new": None})
    assert lab.post(path, json={"client_id": "c3", "versions": newer}).status_code == 409


def test_a_running_request_keeps_the_connections_it_started_with(lab):
    laid(lab, CHAIN)
    lab.app.state.lab_runs.pace = 1
    started = sent(lab).json()
    assert started["state"] == "running"
    first = started["system"]["connections"]
    assert save(lab, change("b.n", "a", None)).status_code == 200
    lab_id = current(lab)["id"]
    lab.post(f"/api/labs/{lab_id}/requests/{started['id']}/fast-forward")

    read = ended(lab)
    assert read["state"] == "finished" and read["output"] is not None
    assert read["system"]["connections"] == first


def test_changes_that_name_no_part_or_one_input_twice_are_refused(lab, database):
    lab_id = laid(lab, SINGLE)
    assert save(lab, change("gone.n", None, "n")).status_code == 404
    assert save(lab, change("add.by", None, "gone")).status_code == 404
    assert save(lab, change("n.by", None, "n")).status_code == 404
    twice = change("add.by", None, "n")
    assert save(lab, twice, twice).status_code == 422
    other = browsing(database, OTHER)
    assert save(other, change("add.by", None, "n"), lab_id=lab_id).status_code == 404
    assert lines(lab) == {"n > add.n"}

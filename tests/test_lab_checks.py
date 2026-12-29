import json
import time
from contextlib import asynccontextmanager
from typing import Any

import pytest
from sqlalchemy import func, select
from test_lab_calls import modelled
from test_lab_connecting import change, save
from test_lab_current import create
from test_lab_requests import told, watched  # noqa: F401
from test_lab_system import (
    ADD,
    CHAIN,
    SINGLE,
    built,
    challenge,
    current,
    laid,
    practising,
    scenario,
    sent,
    versions,
)

from climb.calls import Reply
from climb.lab import credits, flow
from climb.lab.challenges import ScenarioStore
from climb.lab.checks import CheckStore
from climb.lab.models import CallFailed
from climb.lab.scoring import Scoring
from climb.lab.session import SandboxBusy
from climb.lab.system import System
from climb.lab.table import lab_check_cases, lab_checks, lab_model_calls
from climb.log import erased, whole_log
from climb.schema.lab import CheckStopped

USER = "u-4f9c2a"
OTHER = "u-b71e03"
DOWN = CallFailed("The provider failed.", stops=CheckStopped.PROVIDER)
TOO_LONG = CallFailed("The prompt is too long.")
SLOW = "import time\n\n\ndef run(n):\n    time.sleep(0.05)\n    return n + 1\n"


@pytest.fixture(autouse=True)
def direct(monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)


@pytest.fixture
def lab(database):
    with practising(database, USER) as client:
        yield client


@pytest.fixture
def slow(lab):
    """At the page's own pace, where a check outlasts the test."""
    lab.app.state.lab_runs.pace = 1
    yield lab
    if (left := latest(lab)) and left["state"] == "running":
        act(lab, left, "cancel")


def scored(most: int | None = None) -> Scoring:
    """The cases send 0 to 9, and expect the number after each."""
    judges: list[dict[str, Any]] = [{"judges": "answer"}]
    if most is not None:
        judges.append({"large_model_cases": most})
    cases = [{"inputs": {"n": n}, "answer": {"number": n + 1}} for n in range(10)]
    return Scoring.model_validate({"judges": judges, "cases": cases})


def challenged(client, system: System = SINGLE, most: int | None = None, scoring=True) -> str:
    """A lab of the challenge, each part's id its name."""
    of = scenario(
        requirements=["The sum is right.", "Few large calls."][: 1 if most is None else 2]
    )
    held = scored(most).model_dump(mode="json", exclude_none=True) if scoring else None
    kept = challenge(of).model_copy(update={"scoring": held})
    ScenarioStore(client.app.state.root).write([kept], retired=[])
    assert create(client, "add-one", "first").status_code == 200
    return laid(client, system, n=3)


def start(client, client_id: str = "k1"):
    lab = current(client)
    body = {"client_id": client_id, "versions": versions(lab)}
    return client.post(f"/api/labs/{lab['id']}/checks", json=body)


def latest(client):
    return client.get(f"/api/labs/{current(client)['id']}/checks/latest").json()


def act(client, check, what: str):
    path = f"/api/labs/{current(client)['id']}/checks/{check['id']}/{what}"
    return client.post(path, json={})


def until(client, ready):
    deadline = time.monotonic() + 30
    while not ready(read := latest(client)):
        assert time.monotonic() < deadline, read
        time.sleep(0.01)
    return read


def ended(client):
    return until(client, lambda read: read["state"] != "running")


def checked(client):
    assert start(client).status_code == 200
    return ended(client)


def adding(code: str) -> System:
    return built({"add": code}, "n > add.n", output="add")


def wrong_under(n: int) -> System:
    return adding(f"def run(n):\n    return n + (0 if n < {n} else 1)\n")


def asking(large: str = "True", caught: str = "n + 1") -> System:
    """Calls the large model where `large` holds, and answers `caught` where
    the call failed."""
    return adding(
        "from lab import ModelError, call_model\n\n\ndef run(n):\n    try:\n"
        f"        call_model('a', tier='large' if {large} else 'small')\n"
        f"    except ModelError:\n        return {caught}\n    return n + 1\n"
    )


def said(text: str = "b") -> Reply:
    return Reply(text=text, stop_reason="stop", input_tokens=7, output_tokens=9, cost=0.25)


@pytest.mark.parametrize(("wrong", "state"), [(0, "passed"), (1, "passed"), (2, "failed")])
def test_nine_right_cases_pass_and_every_case_runs(lab, wrong, state):
    challenged(lab, wrong_under(wrong))
    done = checked(lab)

    assert (done["state"], done["stopped"], done["right"]) == (state, None, 10 - wrong)
    assert (done["needed"], done["total"], len(done["cases"])) == (9, 10, 10)
    assert done["requirements"] == [{"text": "The sum is right.", "cases": wrong, "most": None}]
    # the expected answer of a wrong case alone
    assert [each["expected"] for each in done["cases"]] == [
        n + 1 if n < wrong else None for n in range(10)
    ]
    assert all(each["simulated_seconds"] > 0 for each in done["cases"])


def test_a_passed_check_finishes_its_lab_for_good(lab):
    """A later failed check takes nothing back, and another lab of the
    challenge is not finished."""

    def finished() -> dict[str, bool]:
        return {each["id"]: each["finished"] for each in lab.get("/api/labs").json()}

    challenged(lab, wrong_under(2))
    own = current(lab)["id"]
    assert (checked(lab)["finished"], finished()) == (False, {own: False})
    laid(lab, wrong_under(0), n=3)
    assert start(lab, "k2").status_code == 200
    assert ended(lab)["finished"]
    laid(lab, wrong_under(2), n=3)
    assert start(lab, "k3").status_code == 200
    failed = ended(lab)
    assert (failed["state"], failed["finished"], finished()) == ("failed", True, {own: True})

    other = create(lab, "add-one", "second").json()["id"]
    assert finished() == {own: True, other: False}


def test_a_check_leaves_the_typed_inputs_and_records_its_requests(lab):
    lab_id = challenged(lab)
    before = current(lab)["inputs"]
    done = checked(lab)

    assert current(lab)["inputs"] == before
    path = f"/api/labs/{lab_id}/requests/latest"
    last = lab.get(path).json()
    assert last["id"] == done["cases"][-1]["request_id"]
    assert (last["inputs"], last["output"]) == ({"n": 9}, 10)


def test_a_system_with_no_answer_connected_fails(lab):
    challenged(lab, built({"add": ADD}, "n > add.n", output=None))
    done = checked(lab)

    assert (done["state"], done["right"]) == ("failed", 0)
    assert {each["failure"] for each in done["cases"]} == {"no_answer"}
    assert done["requirements"][0]["cases"] == 10


def test_a_case_whose_request_fails_is_wrong_and_the_others_run(lab):
    challenged(lab, adding("def run(n):\n    return 1 // n and n + 1 or n + 1\n"))
    done = checked(lab)

    assert (done["state"], done["right"]) == ("passed", 9)
    assert (done["cases"][0]["failure"], done["cases"][0]["missed"]) == ("request", [0])


@pytest.mark.parametrize(("calls", "state"), [(2, "passed"), (3, "failed")])
def test_the_limit_on_the_large_model_is_exact(lab, calls, state):
    """A call that failed for the system's own reason counts too."""
    challenged(lab, asking(large=f"n < {calls}"), most=2)
    modelled(lab, TOO_LONG, *[said()] * 9)
    done = checked(lab)

    assert (done["state"], done["right"]) == (state, 10)
    assert done["requirements"][1] == {"text": "Few large calls.", "cases": calls, "most": 2}
    assert [each["called_large"] for each in done["cases"]].count(True) == calls
    assert done["cases"][-1]["tokens"] == {"small": 16}


def test_a_failed_provider_ends_the_check_after_its_case(lab, database):
    challenged(lab, asking(caught="None"))
    modelled(lab, said(), DOWN)
    done = checked(lab)

    assert (done["state"], done["stopped"]) == ("no_verdict", "provider")
    assert len(done["cases"]) == 1
    with database.connect() as conn:
        query = select(lab_model_calls.c.provider_failed).order_by(lab_model_calls.c.appended)
        assert list(conn.scalars(query)) == [None, True]


def test_a_right_answer_after_a_failed_provider_counts(lab):
    challenged(lab, asking())
    modelled(lab, DOWN, *[said()] * 9)
    assert checked(lab)["state"] == "passed"


def test_a_call_that_failed_for_the_system_s_reason_is_a_wrong_case(lab, database):
    challenged(lab, asking(caught="None"))
    modelled(lab, *[TOO_LONG] * 2, *[said()] * 8)
    done = checked(lab)

    assert (done["state"], done["right"], len(done["cases"])) == ("failed", 8, 10)
    with database.connect() as conn:
        failed = select(lab_model_calls.c.provider_failed).where(
            lab_model_calls.c.state == "failed"
        )
        assert set(conn.scalars(failed)) == {False}


def test_too_few_credits_end_the_check_though_the_code_goes_on(lab, monkeypatch):
    challenged(lab, asking())
    monkeypatch.setattr(credits, "ALLOWANCE", 0.2)
    modelled(lab, *[said()] * 10)
    done = checked(lab)

    assert (done["state"], done["stopped"]) == ("no_verdict", "credits")
    assert len(done["cases"]) < 10


def test_no_models_end_the_check(lab):
    challenged(lab, asking())
    done = checked(lab)
    assert (done["state"], done["stopped"], done["cases"]) == ("no_verdict", "no_models", [])


def test_no_free_sandbox_ends_the_check(lab, monkeypatch):
    @asynccontextmanager
    async def full(workers, **_):
        if workers:
            raise SandboxBusy("no slot")
        yield

    challenged(lab)
    monkeypatch.setattr(flow, "opened", full)
    done = checked(lab)
    assert (done["state"], done["stopped"], done["cases"]) == ("no_verdict", "sandbox", [])


def test_a_check_a_stopped_server_left_running_ends_as_it_is_read(lab, database):
    lab_id = challenged(lab)
    store = CheckStore(database)
    store.begin(lab_id, "k1", SINGLE, ["The sum is right."], scored())

    read = latest(lab)
    assert (read["state"], read["stopped"]) == ("no_verdict", "server")
    assert start(lab, "k2").status_code == 200
    assert ended(lab)["state"] == "passed"


@pytest.mark.parametrize("of", ["check", "request"])
def test_a_cancel_ends_the_check_at_once(slow, of):
    lab_id = challenged(slow)
    check = start(slow).json()
    if of == "check":
        assert act(slow, check, "cancel").json()["state"] == "no_verdict"
    else:
        path = f"/api/labs/{lab_id}/requests"
        request = slow.get(f"{path}/latest").json()
        assert slow.post(f"{path}/{request['id']}/cancel", json={}).status_code == 200
    done = ended(slow)
    assert (done["stopped"], done["cases"]) == ("cancelled", [])
    # an ended check stays as it is, and the lab is free
    assert act(slow, check, "cancel").json() == done
    assert act(slow, check, "fast-forward").json() == done
    assert sent(slow, "c1").status_code == 200


def edit_code(client):
    path = f"/api/labs/{current(client)['id']}/workers/a"
    draft = {"draft": "def run(n):\n    return n\n", "draft_version": 1}
    version = client.put(path, json=draft).json()["version"]
    return client.post(f"{path}/apply", json={"draft_version": version, "worker_revision": 1})


def rename(client, part: str, name: str):
    path = f"/api/labs/{current(client)['id']}/workers/{part}/name"
    return client.put(path, json={"name": name})


def place(client, part: str):
    """With no input connected, so a request leaves it out."""
    path = f"/api/labs/{current(client)['id']}/workers"
    return client.post(path, json={"id": part, "place": {"x": 0, "y": 0}})


def remove(client):
    path = f"/api/labs/{current(client)['id']}/workers/remove"
    return client.post(path, json={"workers": ["b"]})


@pytest.mark.parametrize(
    "edit",
    [
        edit_code,
        lambda client: save(client, change("b.n", "a", "n")),
        lambda client: save(client, answer={"old": "b", "new": "a"}),
        remove,
    ],
    ids=["code", "connection", "answer", "removed"],
)
def test_an_edit_of_what_runs_ends_the_check(slow, edit):
    challenged(slow, CHAIN)
    start(slow)
    assert edit(slow).status_code == 200
    done = ended(slow)
    assert (done["state"], done["stopped"]) == ("no_verdict", "edited")


def test_other_edits_leave_the_check_running(slow):
    lab_id = challenged(slow, CHAIN)
    start(slow)
    root = f"/api/labs/{lab_id}"
    place = {"x": 0, "y": 0}
    for path, body in [
        ("workers/a", {"draft": "typed", "draft_version": 1}),
        ("workers/a/name", {"name": "renamed"}),
        ("inputs/n", {"text": "5", "version": 1}),
    ]:
        assert slow.put(f"{root}/{path}", json=body).status_code == 200
    # it has no input connected, so a request leaves it out
    assert slow.post(f"{root}/workers", json={"id": "w1", "place": place}).status_code == 200
    assert latest(slow)["state"] == "running"


@pytest.mark.parametrize(
    ("edit", "outdated"),
    [
        (edit_code, True),
        (remove, True),
        (lambda client: rename(client, "a", "renamed"), False),
        (lambda client: place(client, "w1"), False),
    ],
    ids=["code", "removed", "renamed", "idle"],
)
def test_an_ended_check_says_whether_what_runs_has_changed(lab, edit, outdated):
    challenged(lab, CHAIN)
    assert checked(lab)["outdated"] is False
    assert edit(lab).status_code == 200
    assert latest(lab)["outdated"] is outdated


def test_each_case_is_told_by_the_inputs_that_differ(lab):
    """The input that every case shares is left out."""
    system = built({"add": ADD}, "n > add.n", "by > add.by", output="add", inputs="n by")
    cases = [{"inputs": {"n": n, "by": 1}, "answer": {"number": n + 1}} for n in range(10)]
    scoring = Scoring.model_validate({"judges": [{"judges": "answer"}], "cases": cases})
    held = scoring.model_dump(mode="json", exclude_none=True)
    of = scenario(system, requirements=["The sum is right."])
    kept = challenge(of).model_copy(update={"scoring": held})
    ScenarioStore(lab.app.state.root).write([kept], retired=[])
    assert create(lab, "add-one", "first").status_code == 200
    laid(lab, system, n=3, by=1)
    assert [each["asked"] for each in checked(lab)["cases"]] == [[str(n)] for n in range(10)]


def test_a_case_s_request_is_read_alone(lab, database):
    challenged(lab, wrong_under(1))
    first = checked(lab)["cases"][0]["request_id"]
    path = f"/api/labs/{current(lab)['id']}/requests/{first}"
    read = lab.get(path).json()
    assert (read["id"], read["output"], read["inputs"]) == (first, 0, {"n": 0})
    with practising(database, OTHER) as other:
        assert other.get(path).status_code == 404


def test_the_lab_says_whether_it_can_be_checked(lab):
    challenged(lab)
    assert current(lab)["about"]["has_cases"] is True
    challenged(lab, scoring=False)
    assert current(lab)["about"]["has_cases"] is False


def test_a_running_check_refuses_any_other_run(slow):
    challenged(slow)
    check = start(slow).json()

    refused = sent(slow)
    assert (refused.status_code, refused.json()["detail"]) == (
        409,
        "A check is already running in this lab.",
    )
    assert start(slow, "k2").status_code == 409
    # a start whose answer was lost, sent again
    assert start(slow).json()["id"] == check["id"]


def test_the_lab_stays_held_between_two_cases(lab):
    """Sent all the while, no request comes between those of the check."""
    challenged(lab)
    start(lab)
    codes = set()
    while latest(lab)["state"] == "running":
        response = sent(lab, "between")
        if latest(lab)["state"] == "running":
            codes.add(response.status_code)
    assert codes <= {409}


def test_one_press_fast_forwards_the_whole_check(slow):
    """Each case is over 50 simulated seconds."""
    challenged(slow, adding(SLOW))
    check = start(slow).json()
    assert act(slow, check, "fast-forward").status_code == 200
    done = ended(slow)

    assert done["state"] == "passed"
    assert all(each["simulated_seconds"] > 50 for each in done["cases"])


def test_a_lab_without_cases_has_no_check(lab):
    challenged(lab, scoring=False)
    refused = start(lab)
    assert (refused.status_code, refused.json()["detail"]) == (422, "This lab has no check.")
    assert latest(lab) is None


def test_a_challenge_whose_inputs_changed_is_refused(lab):
    lab_id = challenged(lab)
    laid(lab, built({"add": ADD}, "m > add.n", output="add", inputs="m"), m=3)
    assert start(lab).status_code == 422
    assert lab.get(f"/api/labs/{lab_id}/checks/latest").json() is None


def test_another_user_s_check_is_missing(lab, database):
    lab_id = challenged(lab)
    done = checked(lab)
    with practising(database, OTHER) as other:
        path = f"/api/labs/{lab_id}/checks"
        assert other.get(f"{path}/latest").status_code == 404
        assert other.post(f"{path}/{done['id']}/cancel", json={}).status_code == 404


def test_a_watching_page_is_told_of_the_check(watched, database):  # noqa: F811
    """As an event of its own, which a page that knows no check ignores."""
    laptop, phone = watched
    held = challenge(scenario(requirements=["The sum is right."]))
    scoring = scored().model_dump(mode="json", exclude_none=True)
    ScenarioStore(database).write([held.model_copy(update={"scoring": scoring})], retired=[])
    lab_id = create(phone, "add-one", "first").json()["id"]
    seen = []
    with laptop.stream("GET", f"/api/labs/{lab_id}/changes") as stream:
        check = start(phone).json()
        phone.post(f"/api/labs/{lab_id}/checks/{check['id']}/fast-forward", json={})
        lines = stream.iter_lines()
        for line in lines:
            if line == "event: check":
                seen.append(json.loads(next(lines)[6:]))
                if seen[-1]["state"] != "running":
                    break
    assert seen[-1] == latest(phone) and seen[-1]["state"] == "passed"
    counts = [len(each["cases"]) for each in seen]
    assert counts == sorted(counts) and len(set(counts)) > 2


def test_the_checks_join_the_export_and_the_erasure(lab, database):
    challenged(lab, wrong_under(1))
    done = checked(lab)

    (check,) = whole_log(database, USER).lab_checks
    assert (check.id, check.state) == (done["id"], "passed")
    # the export has the expected answer of each case
    assert [each.expected for each in check.cases] == list(range(1, 11))
    left = erased(database, USER)
    assert (left["lab_checks"], left["lab_check_cases"]) == (1, 10)


def test_an_account_is_erased_while_its_check_runs(slow, database):
    challenged(slow)
    start(slow)
    assert erased(database, USER)["lab_checks"] == 1
    runs = slow.app.state.lab_runs
    deadline = time.monotonic() + 5
    while runs.checking and time.monotonic() < deadline:
        time.sleep(0.05)
    assert not runs.checking
    with database.connect() as conn:
        for table in (lab_checks, lab_check_cases):
            assert conn.execute(select(func.count()).select_from(table)).scalar_one() == 0

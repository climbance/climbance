import io
import json

import pytest
from commands import connected, run_cli
from helpers import PROVENANCE, browsing, logged, machine_claim, seed_problem
from matching import card, seeded, template
from sqlalchemy import select, text
from sqlalchemy.exc import ProgrammingError
from test_seed_knowledge import authored

from climb import mint
from climb.calls.table import calls
from climb.cases import CaseLog
from climb.knowledge import read_module, seed_module, sync
from climb.log import (
    AttemptLog,
    Provider,
    SittingStore,
    account_deleted,
    erased,
    signed_in,
    whole_log,
)
from climb.log.assistant import reserve_run
from climb.log.owned import KNOWLEDGE
from climb.log.table import attempts, identities, sessions, users
from climb.schema import FailureMode
from climb.storage import Database

AUTHOR = "u-4f9c2a"
OTHER = "u-b71e03"
DOUBLE = "def solve(n):\n    return n * 2\n"


@pytest.fixture
def practised(database, tmp_path):
    """Both users' logs, each written as the drill loop writes one, with a
    machine claim beside the loop's own records, and each with a knowledge log
    the app synced."""
    seed_problem(database, id="p1", techniques=["greedy", "sorting"])
    for args, expected in (([1], 2), ([3], 6)):
        CaseLog(database).append(mint.case("p1", args, expected, provenance=PROVENANCE))
    seed_module(read_module(authored(tmp_path)), root=database)
    for user_id in (AUTHOR, OTHER):
        practise(database, user_id)
        sync(database, user_id, "phone", KNOWLEDGE_LINES, {})
    return database


T1 = "2026-11-09T10:00:00+00:00"
# one record of each kind the app syncs
KNOWLEDGE_LINES = [
    {"kind": "attempt", "client_id": "k1", "t": T1, "course": "python", "id": "types-1",
     "ok": True},
    {"kind": "session", "client_id": "k2", "t": T1, "mode": "next", "score": 1, "n": 1},
    {"kind": "status", "client_id": "k3", "t": T1, "course": "python", "status": "paused"},
    {"kind": "focus", "client_id": "k4", "t": T1, "course": "python", "topic": "core", "sub": None},
    {"kind": "lesson", "client_id": "k5", "t": T1, "course": "python", "lesson": "names",
     "status": "done"},
    {"kind": "setting", "client_id": "k7", "t": T1, "name": "new_per_day", "n": 15},
    {"kind": "raise", "client_id": "k8", "t": T1, "n": 5},
    {"kind": "order", "client_id": "k9", "t": T1, "courses": ["python"]},
]  # fmt: skip


def practise(database, user_id: str) -> None:
    client = browsing(database, user_id)
    sitting_id = client.post("/api/problems/p1/sittings").json()["sitting"]["id"]
    client.post(f"/api/sittings/{sitting_id}/start")
    client.post(f"/api/sittings/{sitting_id}/pause")
    client.post(f"/api/sittings/{sitting_id}/resume")
    submitted = client.post(f"/api/sittings/{sitting_id}/submissions", json={"code": DOUBLE})
    attempt_id = submitted.json()["attempt"]["id"]
    client.post(
        f"/api/attempts/{attempt_id}/claims", json={"techniques": ["greedy"], "confidence": "sure"}
    )
    log = AttemptLog(database)
    # a call about this user's code alone
    logged(log, machine_claim(attempt_id, ["sorting"], call_id=f"call-{user_id}"))
    # naming the call the problem's cases name too, which erasing one log keeps
    shared = machine_claim(attempt_id, ["greedy"], call_id="call-1", temperature=None)
    logged(log, shared)
    log.append_self_label(mint.self_label(attempt_id, FailureMode.RUST))


def test_a_user_s_log_reads_out_whole_and_alone(practised):
    """Every record the loop and the classifier wrote, and none of another
    user's."""
    read = whole_log(practised, AUTHOR)

    (sitting,) = read.sittings
    (attempt,) = read.attempts
    (verification,) = read.verifications
    assert sitting.user_id == attempt.user_id == AUTHOR
    assert len(sitting.pauses) == 1
    assert len(verification.results) == 2
    owned = {attempt.id}
    assert {one.attempt_id for one in [*read.claims, *read.self_labels]} == owned
    assert len(read.claims) == 3
    assert {one.id for one in read.calls} == {f"call-{AUTHOR}", "call-1"}


def test_export_includes_only_the_users_assisted_run_times(practised):
    for user in (AUTHOR, OTHER):
        (sitting,) = SittingStore(practised).all(user)
        reserve_run(practised, sitting.id, sitting.started_at)
        assert whole_log(practised, user).assisted_runs[0].sitting_id == sitting.id
    (run,) = whole_log(practised, AUTHOR).assisted_runs
    (owned,) = SittingStore(practised).all(AUTHOR)
    assert (run.sitting_id, run.created_at) == (owned.id, owned.started_at)
    assert erased(practised, AUTHOR)["assisted_runs"] == 1
    assert len(whole_log(practised, OTHER).assisted_runs) == 1


def test_export_sees_one_snapshot_if_the_log_is_erased_mid_read(practised, monkeypatch):
    expected = whole_log(practised, AUTHOR)
    read_sittings = SittingStore.all
    writer = Database(engine=practised.engine)

    def read_then_erase(store, user_id):
        held = read_sittings(store, user_id)
        erased(writer, user_id)
        return held

    with monkeypatch.context() as patch:
        patch.setattr(SittingStore, "all", read_then_erase)
        assert whole_log(practised, AUTHOR) == expected
    assert not whole_log(practised, AUTHOR).attempts


def test_each_log_reader_reads_the_user_s_records_in_the_query(practised):
    """A reader given a user never loads another user's log to filter it."""
    log = AttemptLog(practised)

    assert {one.user_id for one in log.attempts(AUTHOR)} == {AUTHOR}
    assert {one.user_id for one in SittingStore(practised).all(OTHER)} == {OTHER}
    authored = {one.id for one in log.attempts(AUTHOR)}
    for records in (log.claims(AUTHOR), log.self_labels(AUTHOR)):
        assert {one.attempt_id for one in records} == authored
    assert {one.attempt_id for one in log.verifications(AUTHOR)} == authored


def test_erasing_a_log_leaves_another_user_s_log_whole(practised):
    """The author's log is the evidence every eval reads, so another user's
    erasure must not reach it."""
    before = whole_log(practised, OTHER)

    erased(practised, AUTHOR)

    assert whole_log(practised, OTHER) == before
    emptied = whole_log(practised, AUTHOR)
    assert emptied.model_dump(exclude={"user_id"}) == {
        "sittings": [],
        "timers": [],
        "assistant_turns": [],
        "assisted_runs": [],
        "assistant_suggestions": [],
        "suggestion_events": [],
        "attempts": [],
        "verifications": [],
        "claims": [],
        "self_labels": [],
        "predictions": [],
        "card_runs": [],
        "recall_attempts": [],
        "retirement_requests": [],
        "feedback": [],
        "run_faults": [],
        "test_runs": [],
        "recall_practices": [],
        "calls": [],
        "answers": [],
        "stints": [],
        "module_status_changes": [],
        "focuses": [],
        "lesson_marks": [],
        "limit_raises": [],
        "module_orders": [],
        "setting_changes": [],
        "labs": [],
        "lab_worker_revisions": [],
        "lab_revisions": [],
        "lab_requests": [],
        "lab_checks": [],
    }


def test_erasing_counts_what_left_each_table(practised):
    counted = erased(practised, AUTHOR)

    assert counted == {
        "attempt_verification_case_results": 2,
        "attempt_verifications": 1,
        "attempt_claims": 3,
        "self_labels": 1,
        "attempts": 1,
        "suggestion_events": 0,
        "assistant_suggestions": 0,
        "assistant_turns": 0,
        "assisted_runs": 0,
        "test_run_cases": 0,
        "test_runs": 0,
        "sitting_pauses": 1,
        "sittings": 1,
        "timer_pauses": 0,
        "timers": 0,
        # the card runs and the recalls of a user who studied no card
        "recall_attempt_case_results": 0,
        "recall_attempts": 0,
        "recall_practice_case_results": 0,
        "recall_practices": 0,
        "predictions": 0,
        "retirement_requests": 0,
        "feedback": 0,
        "run_faults": 0,
        "card_run_probes": 0,
        "card_runs": 0,
        "lab_check_cases": 0,
        "lab_checks": 0,
        "lab_deliveries": 0,
        "lab_values": 0,
        "lab_model_calls": 0,
        "lab_operations": 0,
        "lab_requests": 0,
        "lab_revision_connections": 0,
        "lab_revision_parts": 0,
        "lab_revision_workers": 0,
        "lab_revisions": 0,
        "lab_connections": 0,
        "lab_inputs": 0,
        "lab_workers": 0,
        "lab_worker_revision_inputs": 0,
        "lab_worker_revisions": 0,
        "lab_parts": 0,
        "labs": 0,
        "answers": 1,
        "stints": 1,
        "module_status_changes": 1,
        "focuses": 1,
        "lesson_marks": 1,
        "limit_raises": 1,
        "module_orders": 1,
        "setting_changes": 1,
        "calls": 1,
    }


def test_a_call_another_record_names_outlives_the_erasure(practised):
    """The problem's cases and the other user's claim name the shared call, so
    only the call about the erased user's code goes."""
    erased(practised, AUTHOR)

    with practised.connect() as conn:
        left = set(conn.execute(select(calls.c.id)).scalars())
    assert f"call-{AUTHOR}" not in left
    assert {"call-1", f"call-{OTHER}"} <= left


def test_the_account_outlives_its_log(practised):
    """The log goes, and the user stays signed in to start a new one."""
    erased(practised, AUTHOR)

    with practised.connect() as conn:
        assert AUTHOR in set(conn.execute(select(users.c.id)).scalars())
        assert conn.execute(select(sessions.c.id).where(sessions.c.user_id == AUTHOR)).first()


def test_a_delete_outside_an_erasure_is_still_refused(practised):
    """The setting lasts the erasing transaction alone."""
    erased(practised, AUTHOR)

    with pytest.raises(ProgrammingError, match="append-only"), practised.begin() as conn:
        conn.execute(text("DELETE FROM attempts"))


def test_an_update_is_refused_even_while_erasing(practised):
    """Erasing deletes a whole log; no record is ever revised in place."""
    with pytest.raises(ProgrammingError, match="append-only"), practised.begin() as conn:
        conn.execute(text("SET LOCAL climb.erasing = 'on'"))
        conn.execute(attempts.update().values(solved=False))


def test_the_terminal_prints_a_user_s_log(practised, monkeypatch, capsys):
    connected(practised, monkeypatch)

    run_cli(monkeypatch, "log", "export", "--user", AUTHOR)

    printed = json.loads(capsys.readouterr().out)
    assert printed["user_id"] == AUTHOR
    assert [one["user_id"] for one in printed["attempts"]] == [AUTHOR]


def test_the_terminal_erases_a_log_once_the_user_id_is_typed_back(practised, monkeypatch, capsys):
    connected(practised, monkeypatch)
    monkeypatch.setattr("sys.stdin", io.StringIO(f"{AUTHOR}\n"))

    run_cli(monkeypatch, "log", "erase", "--user", AUTHOR)

    assert "erased" in capsys.readouterr().out
    assert whole_log(practised, AUTHOR).attempts == []


def test_a_mistyped_confirmation_erases_nothing(practised, monkeypatch):
    connected(practised, monkeypatch)
    monkeypatch.setattr("sys.stdin", io.StringIO(f"{OTHER}\n"))

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "log", "erase", "--user", AUTHOR)

    assert exit_info.value.code == 1
    assert len(whole_log(practised, AUTHOR).attempts) == 1


def test_erasing_names_its_user_every_time(monkeypatch):
    """A default would erase the author's own log."""
    monkeypatch.setenv("CLIMB_DEV_LOGIN", AUTHOR)

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "log", "erase")

    assert exit_info.value.code == 2


def test_the_export_carries_the_knowledge_log(practised):
    """`concepts/log-records.md`: one user's whole log is every record keyed to
    that user, the app's included."""
    exported = whole_log(practised, AUTHOR)

    assert [answer.client_id for answer in exported.answers] == ["k1"]
    assert [len(getattr(exported, name)) for name in KNOWLEDGE] == [1] * len(KNOWLEDGE_LINES)


def test_the_export_carries_the_card_runs_and_the_recalls(practised):
    """An erasure deletes both, so the copy a user is given holds both."""
    seeded(practised, card(templates=[template("longest-valid-window")]))
    browsing(practised, AUTHOR).post("/api/cards/sliding-window/runs").raise_for_status()

    (run,) = whole_log(practised, AUTHOR).card_runs
    assert run.user_id == AUTHOR
    assert whole_log(practised, OTHER).card_runs == []


@pytest.fixture
def signed_up(database):
    user_id = signed_in(database, Provider.GOOGLE, "google-7", "solver@example.com")
    signed_in(database, Provider.GITHUB, "github-9", "other@example.com")
    return database, user_id


def test_deleting_an_account_leaves_no_trace_of_its_email(signed_up):
    database, user_id = signed_up
    browsing(database, user_id)

    counted = account_deleted(database, user_id)

    assert counted["users"] == counted["identities"] == 1
    assert counted["sessions"] == 1
    with database.connect() as conn:
        assert user_id not in set(conn.execute(select(users.c.id)).scalars())
        assert conn.execute(select(identities.c.email)).scalars().all() == ["other@example.com"]


def test_deleting_an_account_erases_its_log(practised):
    before = whole_log(practised, OTHER)

    counted = account_deleted(practised, AUTHOR)

    assert counted["attempts"] == 1
    assert whole_log(practised, AUTHOR).attempts == []
    assert whole_log(practised, OTHER) == before


def test_the_terminal_deletes_an_account_once_the_user_id_is_typed_back(
    practised, monkeypatch, capsys
):
    """`climb log delete` runs the account menu's deletion, leaving no row."""
    connected(practised, monkeypatch)
    monkeypatch.setattr("sys.stdin", io.StringIO(f"{AUTHOR}\n"))

    run_cli(monkeypatch, "log", "delete", "--user", AUTHOR)

    assert "1 users" in capsys.readouterr().out
    with practised.connect() as conn:
        keyed = conn.execute(
            text(
                "SELECT table_name FROM information_schema.columns"
                " WHERE table_schema = current_schema() AND column_name = 'user_id'"
            )
        ).scalars()
        for table in keyed:
            named = text(f"SELECT count(*) FROM {table} WHERE user_id = :user")
            assert conn.execute(named, {"user": AUTHOR}).scalar() == 0, table
        assert AUTHOR not in set(conn.execute(select(users.c.id)).scalars())
    assert whole_log(practised, OTHER).attempts


def test_a_mistyped_confirmation_deletes_no_account(practised, monkeypatch):
    connected(practised, monkeypatch)
    monkeypatch.setattr("sys.stdin", io.StringIO(f"{OTHER}\n"))

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "log", "delete", "--user", AUTHOR)

    assert exit_info.value.code == 1
    assert len(whole_log(practised, AUTHOR).attempts) == 1

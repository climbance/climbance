from datetime import UTC, datetime, timedelta
from itertools import count

import pytest
from commands import connected, run_cli
from sqlalchemy import ARRAY, Boolean, DateTime, Enum, Float, Integer, Text, insert
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import DBAPIError

from climb.cli.seam_rules import SEAMS, Seam
from climb.cli.seams import broken_seams
from climb.judging import digest
from climb.storage import metadata

NOW = datetime(2026, 6, 1, tzinfo=UTC)
CODE = "def solve(xs):\n    return sorted(xs)\n"
_ids = count()


def at(days: float) -> datetime:
    return NOW - timedelta(days=days)


def _filler(column):
    if column.name == "call_id":
        return "call-1"
    kind = column.type
    if isinstance(kind, Enum):
        return kind.enums[0]
    if isinstance(kind, ARRAY):
        return []
    if isinstance(kind, JSONB):
        return {}
    if isinstance(kind, Boolean):
        return False
    if isinstance(kind, DateTime):
        return at(30)
    if isinstance(kind, Integer):
        return 1
    if isinstance(kind, Float):
        return 0.5
    if isinstance(kind, Text):
        return f"x{next(_ids)}"
    raise TypeError(f"{column} needs a value")


def put(root, table: str, **values) -> str:
    """One row, each required column the test leaves out filled with a value
    of its type."""
    held = metadata.tables[table]
    for column in held.c:
        needed = not column.nullable and column.server_default is None
        if column.name not in values and needed and column.identity is None:
            values[column.name] = _filler(column)
    with root.begin() as conn:
        conn.execute(insert(held).values(values))
    return values.get("id", "")


def logged(root, table: str, **values) -> str:
    """A knowledge log row, from user `u-4f9c2a`'s one device."""
    return put(root, table, **{"user_id": "u-4f9c2a", "device": "phone", "at": at(20)} | values)


def world(root) -> None:
    """One learner who did one of everything, each hand-off kept."""
    put(root, "users", id="u-4f9c2a", created_at=at(30))
    put(
        root,
        "sessions",
        id="s1",
        user_id="u-4f9c2a",
        created_at=at(30),
        last_used_at=at(1),
        expires_at=NOW + timedelta(days=30),
    )
    put(root, "modules", id="m1", slug="algo")
    put(root, "topics", id="t1", module_id="m1", slug="searching")
    put(
        root,
        "subtopics",
        id="st1",
        topic_id="t1",
        slug="binary-search",
        techniques=["binary-search"],
    )
    put(root, "lessons", id="l1", module_id="m1", slug="bisect")
    put(root, "questions", id="q1", module_id="m1", subtopic_id="st1", lesson="bisect#bounds")
    put(root, "cards", id="c1", slug="binary-search", module="algo", technique="binary-search")
    put(
        root,
        "card_templates",
        id="tp1",
        card_id="c1",
        slug="lower-bound",
        code=CODE,
        optional=False,
    )
    problem(root, "p1")
    put(root, "difficulty_ratings", id="r1", problem_id="p1", score=1500.0)
    put(
        root,
        "sittings",
        id="si1",
        user_id="u-4f9c2a",
        problem_id="p1",
        started_at=at(20),
        ended_at=at(19),
    )
    attempt(root, "a1", solved=True, label="none", finished_at=at(20))
    attempt(root, "a2", solved=False, label="gap", finished_at=at(19.5))
    put(
        root,
        "diagnoses",
        id="d1",
        attempt_id="a2",
        cause="form",
        call_id="call-1",
        created_at=at(19),
    )
    put(
        root,
        "predictions",
        id="pr1",
        user_id="u-4f9c2a",
        act="recall",
        card_id="c1",
        template_id="tp1",
        created_at=at(18),
    )
    put(
        root,
        "recall_attempts",
        id="ra1",
        user_id="u-4f9c2a",
        card_id="c1",
        template_id="tp1",
        created_at=at(18),
        cap_ms=100,
    )
    put(root, "card_runs", id="cr1", user_id="u-4f9c2a", card_id="c1", started_at=at(21))
    put(root, "card_run_probes", card_run_id="cr1", position=0, problem_id="p1", assigned_at=at(21))
    put(
        root,
        "judgement_items",
        id="j1",
        template_id="tp1",
        form_digest=digest(CODE),
        clean=True,
        status="served",
    )
    put(
        root,
        "retirement_requests",
        id="rr1",
        user_id="u-4f9c2a",
        problem_id="p1",
        created_at=at(15),
        note="unclear",
    )
    put(root, "problem_keeps", id="k1", problem_id="p1", created_at=at(14), note="clear")
    logged(root, "answers", id="an1", client_id="an1", question_id="q1", measure="baseline")
    logged(
        root,
        "stints",
        id="sn1",
        client_id="sn1",
        mode="baseline",
        level=0,
        score=0,
        answered=1,
        module_id="m1",
        topic_id="t1",
    )
    logged(root, "answers", id="an2", client_id="an2", question_id="q1", measure="delayed")
    logged(
        root, "focuses", id="f1", client_id="f1", module_id="m1", topic_id="t1", subtopic_id="st1"
    )
    logged(root, "module_orders", id="o1", client_id="o1", module_ids=["m1"])
    logged(
        root,
        "certification_exams",
        id="ce1",
        client_id="ce1",
        module_id="m1",
        topic_id="t1",
        level=0,
        score=1,
        answered=1,
    )
    ai_world(root)


def problem(root, id: str, **values) -> None:
    put(root, "problems", id=id, status="created", target_template_id="tp1", **values)
    put(
        root,
        "solutions",
        id=f"{id}-c",
        problem_id=id,
        role="canonical",
        code=CODE,
        call_id="call-1",
        created_at=at(30),
    )
    put(
        root,
        "solutions",
        id=f"{id}-r",
        problem_id=id,
        role="reference",
        code=CODE,
        call_id="call-1",
        created_at=at(30),
    )
    put(root, "verifications", id=f"{id}-v", solution_id=f"{id}-c", cap_ms=100)
    put(root, "test_cases", id=f"{id}-t", problem_id=id, args=[[1]], expected=[1])
    put(
        root,
        "template_matches",
        id=f"{id}-m",
        template_id="tp1",
        solution_id=f"{id}-c",
        matched=True,
        source="generator",
    )


def attempt(root, id: str, *, solved: bool, label: str | None, **values) -> None:
    put(
        root,
        "attempts",
        id=id,
        user_id="u-4f9c2a",
        problem_id="p1",
        sitting_id="si1",
        solved=solved,
        code=CODE,
        **values,
    )
    put(root, "attempt_verifications", id=f"{id}-v", attempt_id=id, cap_ms=100)
    put(
        root,
        "attempt_verification_case_results",
        attempt_verification_id=f"{id}-v",
        position=0,
        case_id="p1-t",
        outcome="passed" if solved else "wrong",
        elapsed_ms=1,
        returned=None if solved else [0],
    )
    put(
        root,
        "attempt_claims",
        id=f"{id}-c",
        attempt_id=id,
        techniques=["binary-search"],
        source="user",
        informed_by=[],
    )
    if label:
        put(root, "self_labels", id=f"{id}-l", attempt_id=id, mode=label)


def ai_world(root) -> None:
    put(root, "ai_tasks", id="ai1", status="created")
    put(root, "ai_gradings", id="aig1", ai_task_id="ai1", component="reference", set="hidden")
    put(
        root,
        "ai_sittings",
        id="ais1",
        user_id="u-4f9c2a",
        ai_task_id="ai1",
        hidden_gradings=1,
        started_at=at(10),
        ended_at=at(9),
    )
    put(
        root,
        "ai_attempts",
        id="aia1",
        user_id="u-4f9c2a",
        ai_task_id="ai1",
        ai_sitting_id="ais1",
        set="hidden",
        created_at=at(10),
    )
    put(root, "ai_attempt_gradings", id="aiag1", ai_attempt_id="aia1", set="hidden")


# one insert per rule, on the world, breaking that rule
BREAKS = {
    "attempt-off-sitting": lambda root: (
        problem(root, "p2"),
        put(
            root,
            "attempts",
            user_id="u-4f9c2a",
            problem_id="p2",
            sitting_id="si1",
            finished_at=at(20),
        ),
    ),
    "attempt-after-end": lambda root: attempt(
        root, "a3", solved=True, label=None, finished_at=at(1)
    ),
    "attempt-unverified": lambda root: put(
        root, "attempts", user_id="u-4f9c2a", problem_id="p1", code=CODE, finished_at=at(20)
    ),
    "solved-against-cases": lambda root: (
        attempt(root, "a3", solved=True, label=None, finished_at=at(20)),
        put(
            root,
            "attempt_verification_case_results",
            attempt_verification_id="a3-v",
            position=1,
            case_id="p1-t",
            outcome="crashed",
            error="boom",
        ),
    ),
    "label-against-verdict": lambda root: put(
        root, "self_labels", attempt_id="a1", mode="rust", created_at=at(1)
    ),
    "claim-outside-vocabulary": lambda root: put(
        root,
        "attempt_claims",
        attempt_id="a1",
        techniques=["telepathy"],
        source="user",
        informed_by=[],
    ),
    "cold-on-seen-problem": lambda root: put(
        root,
        "sittings",
        user_id="u-4f9c2a",
        problem_id="p1",
        started_at=at(5),
        cold=True,
        time_limit_sec=1800,
    ),
    "cold-paused": lambda root: (
        problem(root, "p2"),
        put(
            root,
            "sittings",
            id="si2",
            user_id="u-4f9c2a",
            problem_id="p2",
            started_at=at(5),
            cold=True,
            time_limit_sec=1800,
        ),
        put(root, "sitting_pauses", sitting_id="si2", position=0, at=at(5)),
    ),
    "unclaimed-attempt": lambda root: (
        put(
            root,
            "attempts",
            id="a3",
            user_id="u-4f9c2a",
            problem_id="p1",
            sitting_id="si1",
            code=CODE,
            solved=True,
            finished_at=at(20),
        ),
        put(root, "attempt_verifications", attempt_id="a3", cap_ms=100),
    ),
    "failure-undiagnosed": lambda root: attempt(
        root, "a3", solved=False, label="gap", finished_at=at(19.5)
    ),
    "diagnosis-unmeasured": lambda root: (
        attempt(root, "a3", solved=False, label=None, finished_at=at(19.5)),
        put(root, "diagnoses", attempt_id="a3", cause="form", call_id="call-1", created_at=at(19)),
    ),
    "diagnosis-after-pick": lambda root: (
        attempt(root, "a3", solved=False, label=None, finished_at=at(19.5)),
        put(
            root,
            "predictions",
            user_id="u-4f9c2a",
            act="recall",
            card_id="c1",
            template_id="tp1",
            created_at=at(19.4),
        ),
        put(
            root,
            "recall_attempts",
            user_id="u-4f9c2a",
            card_id="c1",
            template_id="tp1",
            created_at=at(19.3),
            cap_ms=100,
        ),
        put(root, "diagnoses", attempt_id="a3", cause="slip", call_id="call-1", created_at=at(19)),
    ),
    "prediction-without-act": lambda root: put(
        root,
        "predictions",
        user_id="u-4f9c2a",
        act="sitting",
        card_id="c1",
        problem_id="p1",
        created_at=at(2),
    ),
    "card-without-subtopic": lambda root: put(
        root, "cards", slug="two-pointers", module="algo", technique="two-pointers"
    ),
    "technique-without-questions": lambda root: put(
        root, "cards", slug="two-pointers", module="algo", technique="two-pointers"
    ),
    "core-template-without-rung": lambda root: put(
        root,
        "card_templates",
        card_id="c1",
        slug="upper-bound",
        position=2,
        code=CODE,
        optional=False,
    ),
    "probe-retired": lambda root: (
        put(
            root,
            "problems",
            id="p3",
            status="retired",
            retired_reason="defective",
            target_template_id="tp1",
        ),
        put(
            root,
            "card_run_probes",
            card_run_id="cr1",
            position=1,
            problem_id="p3",
            assigned_at=at(21),
        ),
    ),
    "item-stale-form": lambda root: put(
        root,
        "key_line_items",
        template_id="tp1",
        form_digest=digest("def solve(): pass\n"),
        status="served",
    ),
    "problem-incomplete": lambda root: put(
        root, "problems", status="created", target_template_id="tp1"
    ),
    "canonical-unmatched": lambda root: (
        problem(root, "p2"),
        put(
            root,
            "solutions",
            id="p2-c2",
            problem_id="p2",
            role="canonical",
            code=CODE,
            call_id="call-1",
            created_at=at(30),
        ),
    ),
    "problem-unrated": lambda root: problem(root, "p2"),
    "request-unanswered": lambda root: put(
        root,
        "retirement_requests",
        user_id="u-4f9c2a",
        problem_id="p1",
        created_at=at(10),
        note="still",
    ),
    "test-without-stint": lambda root: (
        put(root, "topics", id="t2", module_id="m1", slug="sorting"),
        put(root, "subtopics", id="st2", topic_id="t2", slug="merge"),
        put(root, "questions", id="q2", module_id="m1", subtopic_id="st2"),
        logged(
            root,
            "answers",
            client_id="an3",
            question_id="q2",
            measure="placement",
            created_at=at(2),
        ),
    ),
    "delayed-without-baseline": lambda root: (
        put(root, "topics", id="t2", module_id="m1", slug="sorting"),
        put(root, "subtopics", id="st2", topic_id="t2", slug="merge"),
        put(root, "questions", id="q2", module_id="m1", subtopic_id="st2"),
        logged(root, "answers", client_id="an3", question_id="q2", measure="delayed"),
    ),
    "question-lesson-missing": lambda root: put(
        root, "questions", module_id="m1", subtopic_id="st1", lesson="gone#bounds"
    ),
    "focus-retired": lambda root: (
        put(root, "topics", id="t2", module_id="m1", slug="sorting", retired_at=at(3)),
        logged(root, "focuses", client_id="f2", module_id="m1", topic_id="t2", at=at(1)),
    ),
    "order-unknown-module": lambda root: logged(
        root, "module_orders", client_id="o2", module_ids=["m1", "m9"], at=at(1)
    ),
    "exam-outside-module": lambda root: (
        put(root, "modules", id="m2", slug="py"),
        logged(
            root,
            "certification_exams",
            client_id="ce2",
            module_id="m2",
            topic_id="t1",
            level=0,
            score=0,
            answered=1,
        ),
    ),
    "ai-attempt-ungraded": lambda root: put(
        root,
        "ai_attempts",
        user_id="u-4f9c2a",
        ai_task_id="ai1",
        ai_sitting_id="ais1",
        set="visible",
        created_at=at(1),
    ),
    "ai-hidden-overspent": lambda root: (
        put(
            root,
            "ai_attempts",
            id="aia2",
            user_id="u-4f9c2a",
            ai_task_id="ai1",
            ai_sitting_id="ais1",
            set="hidden",
            created_at=at(9.5),
        ),
        put(root, "ai_attempt_gradings", ai_attempt_id="aia2", set="hidden"),
    ),
    "ai-task-without-reference": lambda root: put(root, "ai_tasks", status="created"),
    "account-unpruned": lambda root: put(root, "users", created_at=at(400)),
}


@pytest.fixture
def root(database, monkeypatch):
    return connected(database, monkeypatch)


def broken(root) -> dict[str, list]:
    return {rule: rows for rule, rows in broken_seams(root, NOW).items() if rows}


def test_every_rule_is_broken_by_a_row_here():
    """A rule with no breaking row here is a rule no test reads."""
    assert sorted(BREAKS) == sorted(one.id for one in SEAMS)


def test_a_world_keeping_every_hand_off_breaks_no_rule(root):
    """One of everything, each hand-off kept, reads clean."""
    world(root)
    put(
        root,
        "card_templates",
        card_id="c1",
        slug="framing-procedure",
        position=2,
        kind="procedure",
        code="Name the invariant.",
        optional=False,
    )
    assert broken(root) == {}


@pytest.mark.parametrize("rule", sorted(BREAKS))
def test_a_breaking_row_is_reported_under_its_rule(root, rule):
    """The row a hand-off drops shows under the rule naming that hand-off."""
    world(root)
    BREAKS[rule](root)
    assert rule in broken(root)


def test_the_command_exits_non_zero_on_a_broken_rule(root, monkeypatch, capsys):
    """A broken rule fails the run, so a script reading it stops."""
    world(root)
    BREAKS["probe-retired"](root)
    with pytest.raises(SystemExit) as stopped:
        run_cli(monkeypatch, "seams")
    assert stopped.value.code == 1
    assert "probe-retired" in capsys.readouterr().out


def test_an_empty_store_holds_every_rule(root, monkeypatch, capsys):
    """A store with nothing in it breaks nothing."""
    run_cli(monkeypatch, "seams")
    assert "all 32 rules hold" in capsys.readouterr().out


def test_a_rule_cannot_write(root, monkeypatch):
    """The rules run read-only, so the command is safe on prod."""

    def writes(held, _now):
        put(held, "users", created_at=NOW)
        return []

    monkeypatch.setattr("climb.cli.seams.SEAMS", [Seam("writes", writes)])
    with pytest.raises(DBAPIError, match="read-only"):
        broken_seams(root, NOW)

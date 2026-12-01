from datetime import UTC, datetime

import pytest
from commands import connected, run_cli
from helpers import PROVENANCE
from matching import card, seeded
from sqlalchemy import func, select

from climb.ai_tasks import AIOutcomeLog, AITaskStore
from climb.ai_tasks.table import ai_tasks
from climb.calls import CallLog
from climb.cli.copy_corpus import copied
from climb.generation import Corpus, land
from climb.log import Provider, invite, signed_in
from climb.log.model_recordings import ModelRecordingLog
from climb.mint import site_outcome
from climb.outcomes import OutcomeLog
from climb.problems.table import problems
from climb.schema import (
    AICallSite,
    AIDecisionMeasure,
    AIGrading,
    AISet,
    AISiteOutcome,
    AITask,
    AITaskCase,
    AITaskKind,
    AITaskVariant,
    Call,
    CallSite,
    Component,
    Draft,
    ExpectedSource,
    MachineProvenance,
    ModelRecording,
    RetirementReason,
    SettledCase,
    WritingState,
)
from climb.solutions.table import solutions

CALL = Call(
    id="copy-call-1",
    created_at=datetime(2026, 1, 1, tzinfo=UTC),
    model="a-model",
    effort="high",
    prompt="a prompt",
    prompt_hash="0123456789ab",
    response="{}",
    pin="a-provider/bf16",
    provider="a-provider",
)


def drafted(writing: str) -> Draft:
    provenance = MachineProvenance.of(CALL)
    return Draft(
        id=writing,
        state=WritingState.HARDENED,
        title=f"Widest fair stretch {writing}",
        statement="Given a list of readings, return ...",
        canonical="def solve(xs):\n    return len(xs)\n",
        declared=[{"args": [[1, 2, 3]], "expected": 3}],
        difficulty="medium",
        reference="def solve(xs):\n    return sum(1 for _ in xs)\n",
        generator_provenance=provenance,
        blind_provenance=provenance,
        cases=[
            SettledCase(
                args=[[1, 2, 3]],
                expected=3,
                expected_from=ExpectedSource.REFERENCE,
                provenance=provenance,
            )
        ],
    )


@pytest.fixture
def local(database):
    CallLog(database).append(CALL)
    (seeded_card,) = seeded(database, card())
    return seeded_card.templates[0]


def landed(root, template, writing: str = "w1"):
    one = land(Corpus.at(root), template, drafted(writing))
    OutcomeLog(root).append(
        site_outcome(
            CallSite.GENERATOR, writing, target_template_id=template.id, provenance=PROVENANCE
        )
    )
    OutcomeLog(root).append(
        site_outcome(
            CallSite.BLIND,
            writing,
            target_template_id=template.id,
            problem_id=one.id,
            provenance=PROVENANCE,
        )
    )
    return one


def count(root, table) -> int:
    with root.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_a_problem_lands_with_its_records_under_the_targets_template(
    database, other_database, local
):
    """Each store's seed mints its own template ids, so a copied id would name
    no template there."""
    (theirs,) = seeded(other_database, card())
    problem = landed(database, local)

    copied(database, other_database, write=True)

    there = Corpus.at(other_database)
    assert [one.id for one in there.problems.all()] == [problem.id]
    assert there.problems.all()[0].target_template_id == theirs.templates[0].id
    assert len(there.cases.for_problem(problem.id)) == 1
    assert len(there.solutions.for_problem(problem.id)) == 2
    assert [one.template_id for one in there.matches.matches()] == [theirs.templates[0].id]
    assert [one.site for one in OutcomeLog(other_database).outcomes()] == [
        CallSite.GENERATOR,
        CallSite.BLIND,
    ]


def test_a_second_copy_writes_nothing(database, other_database, local):
    """A copy runs after every sweep, so copied rows are skipped."""
    seeded(other_database, card())
    landed(database, local)
    copied(database, other_database, write=True)

    again = copied(database, other_database, write=True)

    assert all(rows == [] for rows in again.rows.values())


def test_a_problem_the_target_holds_brings_none_of_its_records(database, other_database, local):
    """The deployed store writes claims and ratings of its own, under its own
    ids, so a record of a held problem could stand twice."""
    seeded(other_database, card())
    landed(database, local)
    copied(database, other_database, write=True)
    before = count(other_database, solutions)
    landed(database, local, "w2")

    plan = copied(database, other_database, write=True)

    assert len(plan.rows["problems"]) == 1
    assert len(plan.rows["solutions"]) == 2
    assert count(other_database, solutions) == before + 2


def test_a_target_without_the_card_is_refused_whole(database, other_database, local):
    """A problem whose template the target lacks would name none."""
    landed(database, local)

    plan = copied(database, other_database, write=True)

    assert plan.unseeded == [f"sliding-window/{local.slug}"]
    assert count(other_database, problems) == 0


def test_a_moved_status_is_reported_and_left(database, other_database, local):
    """A retirement is the author's act in one store; the copy only adds."""
    seeded(other_database, card())
    problem = landed(database, local)
    copied(database, other_database, write=True)
    Corpus.at(database).problems.retire(problem.id, RetirementReason.DEFECTIVE)

    plan = copied(database, other_database, write=True)

    assert plan.moved == [(problem.id, "retired", "created")]
    assert Corpus.at(other_database).problems.all()[0].status == "created"


def test_a_dry_run_writes_nothing(database, other_database, local):
    """The first run against prod is read before it writes."""
    seeded(other_database, card())
    landed(database, local)

    plan = copied(database, other_database, write=False)

    assert len(plan.rows["problems"]) == 1
    assert count(other_database, problems) == 0


def ai_landed(root, writing: str = "aw1") -> str:
    task = AITask(
        id=f"task-{writing}",
        created_at=datetime(2026, 1, 1, tzinfo=UTC),
        kind=AITaskKind.RETRIEVAL,
        writing_id=writing,
        setting="the ferry office of Varrow Bay",
        interface="retrieval",
        metric="recall_at_k",
        metric_params={"k": 5},
        interface_params={"k": 5},
        bar=0.8,
        floors={"typical": 0.7},
        documents={"d1": "The ferry leaves at nine."},
        seed=7,
        visible_share=0.2,
        reference_code="def retrieve(q, k): ...",
        baseline_code="def retrieve(q, k): ...",
        models={"embedder": "abc"},
    )
    case = AITaskCase(
        id=f"case-{writing}",
        ai_task_id=task.id,
        position=0,
        input="When does the ferry leave?",
        expected=["d1"],
        slice="typical",
        set=AISet.HIDDEN,
    )
    grading = AIGrading(
        id=f"grading-{writing}",
        created_at=task.created_at,
        ai_task_id=task.id,
        component=Component.REFERENCE,
        set=AISet.HIDDEN,
        run=0,
        score=1.0,
        slice_scores={"typical": 1.0},
        under_floor=[],
        passed=True,
    )
    AITaskStore(root).land(task, [case], [grading])
    for site in (AICallSite.CORPUS, AICallSite.KEY):
        AIOutcomeLog(root).append(
            AISiteOutcome(
                id=f"{site}-{writing}",
                created_at=task.created_at,
                site=site,
                writing_id=writing,
                ai_task_id=task.id if site is AICallSite.KEY else None,
                **PROVENANCE.model_dump(),
            )
        )
    return task.id


def test_an_ai_task_lands_with_its_cases_gradings_and_outcomes(database, other_database):
    """The deployed store serves a task only with the cases it was graded on."""
    id = ai_landed(database)
    CallLog(database).append(CALL)
    recording = ModelRecording(
        **MachineProvenance.of(CALL).model_dump(),
        id="landing-recording",
        ai_task_id=id,
        created_at=CALL.created_at,
        request='{"prompt":"a prompt"}',
        response="{}",
        tokens=1,
    )
    ModelRecordingLog(database).append(recording)

    plan = copied(database, other_database, write=True)

    there = AITaskStore(other_database)
    assert [one.id for one in there.tasks()] == [id]
    assert [one.id for one in there.cases(id)] == ["case-aw1"]
    assert [one.score for one in there.gradings(id)] == [1.0]
    assert ModelRecordingLog(other_database).for_task(id) == [recording]
    assert len(AIOutcomeLog(other_database).for_writing("aw1")) == 2
    assert copied(database, other_database, write=True).rows[ai_tasks.name] == []
    assert len(plan.rows[ai_tasks.name]) == 1


def test_a_key_measured_after_its_task_was_copied_follows_it(database, other_database):
    """`climb ai-task measure` may key a task the deployed store holds."""
    id = ai_landed(database)
    copied(database, other_database, write=True)
    AITaskStore(database).measured(
        AIDecisionMeasure(
            id="m1",
            created_at=datetime(2026, 1, 2, tzinfo=UTC),
            ai_task_id=id,
            stage="rerank",
            kept_score=0.94,
            removed_score=0.976,
            kept_cost=21.0,
            removed_cost=1.0,
            score_low=-0.004,
            score_high=0.076,
            kept_wins=False,
        )
    )

    copied(database, other_database, write=True)

    assert [m.id for m in AITaskStore(other_database).measures(id)] == ["m1"]


def test_a_fault_planted_after_its_task_was_copied_follows_it(database, other_database):
    """`climb ai-task plant` plants on tasks the deployed store holds."""
    id = ai_landed(database)
    copied(database, other_database, write=True)
    AITaskStore(database).planted(
        AITaskVariant(
            id="v1",
            created_at=datetime(2026, 1, 2, tzinfo=UTC),
            ai_task_id=id,
            name="no_overlap",
            slice="split",
            code="def retrieve(q, k): ...",
            clean_code="def retrieve(q, k): ...",
            score=0.8,
            slice_scores={"split": 0.5},
            clean_score=0.9,
            clean_slice_scores={"split": 1.0},
        )
    )

    copied(database, other_database, write=True)

    assert [v.id for v in AITaskStore(other_database).variants(id)] == ["v1"]


def test_one_kind_is_copied_alone(database, other_database, local):
    """`--only ai-tasks` leaves a problem the target lacks where it is."""
    seeded(other_database, card())
    landed(database, local)
    ai_landed(database)

    copied(database, other_database, write=True, kinds=["ai-tasks"])

    assert count(other_database, problems) == 0
    assert count(other_database, ai_tasks) == 1


def url(root) -> str:
    return root.engine.url.render_as_string(hide_password=False)


def test_the_command_counts_a_dry_run_and_writes_nothing(
    database, other_database, local, monkeypatch, capsys
):
    """The author reads the counts before the run that writes."""
    seeded(other_database, card())
    landed(database, local)
    ai_landed(database)
    connected(database, monkeypatch)

    run_cli(monkeypatch, "copy-corpus", "--to", url(other_database), "--dry-run")

    assert "would copy 1 problem(s) and 1 AI task(s)" in capsys.readouterr().out
    assert count(other_database, problems) == 0


def test_the_command_copies_one_kind(database, other_database, local, monkeypatch, capsys):
    """`--only` reaches `copied` from the command line."""
    landed(database, local)
    ai_landed(database)
    connected(database, monkeypatch)

    run_cli(monkeypatch, "copy-corpus", "--to", url(other_database), "--only", "ai-tasks")

    assert "copied 0 problem(s) and 1 AI task(s)" in capsys.readouterr().out
    assert count(other_database, ai_tasks) == 1


def test_the_command_reports_a_moved_status(database, other_database, local, monkeypatch, capsys):
    """A status the target holds differently is printed, and left."""
    seeded(other_database, card())
    problem = landed(database, local)
    copied(database, other_database, write=True)
    Corpus.at(database).problems.retire(problem.id, RetirementReason.DEFECTIVE)
    connected(database, monkeypatch)

    run_cli(monkeypatch, "copy-corpus", "--to", url(other_database))

    assert f"moved  {problem.id}  retired here, created there" in capsys.readouterr().out


def test_the_command_refuses_an_unseeded_target(
    database, other_database, local, monkeypatch, capsys
):
    """A card the target lacks exits non-zero, naming the card."""
    landed(database, local)
    connected(database, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "copy-corpus", "--to", url(other_database))

    assert exit_info.value.code == 1
    assert f"unseeded there: sliding-window/{local.slug}" in capsys.readouterr().out


def test_the_command_refuses_a_call_naming_a_user(database, other_database, monkeypatch):
    """A call carrying a user id is private, so the copy stops whole."""
    invite(database, "solver@example.com")
    user = signed_in(database, Provider.GOOGLE, "google-7", "solver@example.com")
    CallLog(database).append(CALL.model_copy(update={"user_id": user}))
    (seeded_card,) = seeded(database, card())
    seeded(other_database, card())
    landed(database, seeded_card.templates[0])
    connected(database, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "copy-corpus", "--to", url(other_database))

    assert exit_info.value.code == 1


@pytest.mark.parametrize("to", [None, "same"])
def test_the_command_needs_another_store(database, monkeypatch, to):
    """No `--to`, or the store DATABASE_URL names, is refused."""
    connected(database, monkeypatch)
    argv = ["copy-corpus"] + (["--to", url(database)] if to else [])

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, *argv)

    assert exit_info.value.code == 2

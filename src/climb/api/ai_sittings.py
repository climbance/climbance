"""An AI task's sitting at the desk: the tasks, opening a sitting, submitting
to it and reading it back. `api/ai-sitting.md`."""

from collections import Counter
from datetime import UTC, datetime
from functools import partial
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from climb.ai_recordings import recorded
from climb.ai_sitting import (
    Grader,
    GradingQueue,
    decided,
    ended,
    graded_in_turn,
    hidden_used,
    opened,
    owned,
    pending,
    reference_scores,
    submitted,
)
from climb.ai_tasks import AITaskStore
from climb.ai_tasks.decision import DECISIONS
from climb.ai_tasks.served import harness_task
from climb.api.context import Feature, Root, UserId, switched_on
from climb.calls import Transport
from climb.log import AISittingStore
from climb.schema import (
    AIAttempt,
    AIAttemptGrading,
    AIDecision,
    AIDecisionMeasure,
    AISet,
    AISitting,
    AITask,
    AITaskStatus,
    AITaskVariant,
)
from climb.storage import Database

router = APIRouter(dependencies=[switched_on(Feature.AI_TASKS)])


def _now() -> datetime:
    return datetime.now(UTC)


# characters, as a problem's submission is bounded; a retriever is longer
# than a `solve`
Code = Annotated[str, Field(min_length=1, max_length=200_000)]

STARTER = '''import gateway


def index(documents, seed):
    """documents: a list of {"id", "text"}; called once, before any query."""


def retrieve(query, k):
    """Up to k document ids, best first."""
    return []
'''


class AIDocument(BaseModel):
    id: str
    text: str


class AIVisibleCase(BaseModel):
    id: str
    input: str
    expected: list[str]
    slice: str


class AIServedTask(BaseModel):
    """What a learner reads of an AI task. The hidden set is counted per slice
    and nothing else: no hidden input or expected answer leaves the engine."""

    id: str
    kind: str
    setting: str
    metric: str
    metric_params: dict[str, int]
    interface_params: dict[str, int]
    bar: float
    floors: dict[str, float]
    # none is no budget
    token_budget: int | None = None
    index_budget: int | None = None
    documents: list[AIDocument]
    visible: list[AIVisibleCase]
    hidden_counts: dict[str, int]
    starter: str


class AIListedTask(BaseModel):
    """A task to build, or its planted fault to fix where `variant_id` names
    one."""

    id: str
    variant_id: str | None = None
    kind: str
    setting: str
    documents: int
    visible: int
    hidden: int
    # the user's open sitting, and the best hidden score any sitting reached
    open_sitting_id: str | None
    best_hidden: float | None
    passed: bool
    # the open sitting's attempts: a sitting opened and never run holds none
    open_attempts: int = 0
    bar: float


class AIGraded(BaseModel):
    attempt: AIAttempt
    grading: AIAttemptGrading | None  # none while it runs, or where it was lost
    running: bool


class AIReference(BaseModel):
    score: float
    slice_scores: dict[str, float]
    under_floor: list[str]


class AIDecisionView(BaseModel):
    """The sitting's design decision: keep the stage or remove it."""

    stage: str
    answer: AIDecision | None
    # the measured designs and the winner, once the sitting has ended
    measure: AIDecisionMeasure | None


class AIFault(BaseModel):
    """A fix sitting's planted fault. The slice it fails, and the variant's
    hidden scores, are named once a hidden grading answered."""

    slice: str | None
    score: float | None
    slice_score: float | None


class AISittingView(BaseModel):
    sitting: AISitting
    task: AIServedTask
    attempts: list[AIGraded]
    hidden_left: int
    # the reference component's hidden scores, once the sitting has ended
    reference: AIReference | None
    # none where the task offers no design decision
    decision: AIDecisionView | None = None
    # none on a build
    fault: AIFault | None = None


class AIDecisionAnswer(BaseModel):
    keep: bool
    kept_score: float = Field(ge=0, le=1)
    removed_score: float = Field(ge=0, le=1)
    # model inputs per query
    kept_cost: float = Field(gt=0)
    removed_cost: float = Field(gt=0)


class AISubmission(BaseModel):
    code: Code
    set: AISet


@router.get("/ai-tasks")
def ai_tasks(root: Root, user_id: UserId) -> list[AIListedTask]:
    store = AITaskStore(root)
    sittings = AISittingStore(root)
    attempts = {a.id: a for a in sittings.attempts(user_id)}
    hidden = [
        (attempts[g.ai_attempt_id].ai_task_id, attempts[g.ai_attempt_id].ai_sitting_id, g)
        for g in sittings.gradings(user_id)
        if g.set is AISet.HIDDEN and g.fault is None
    ]
    mine = sittings.sittings(user_id)
    variant_of = {s.id: s.ai_task_variant_id for s in mine}
    running = {(s.ai_task_id, s.ai_task_variant_id): s.id for s in mine if s.ended_at is None}
    tried = Counter(a.ai_sitting_id for a in attempts.values())
    listed: list[AIListedTask] = []
    for task in store.tasks():
        if task.status is not AITaskStatus.CREATED:
            continue
        cases = store.cases(task.id)
        for variant_id in [None, *(v.id for v in store.variants(task.id))]:
            key = (task.id, variant_id)
            graded = [
                g
                for task_id, sitting_id, g in hidden
                if task_id == task.id and variant_of.get(sitting_id) == variant_id
            ]
            listed.append(
                AIListedTask(
                    id=task.id,
                    variant_id=variant_id,
                    kind=task.kind.value,
                    setting=task.setting,
                    documents=len(task.documents),
                    visible=sum(1 for c in cases if c.set is AISet.VISIBLE),
                    hidden=sum(1 for c in cases if c.set is AISet.HIDDEN),
                    open_sitting_id=running.get(key),
                    best_hidden=max((g.score for g in graded), default=None),
                    passed=any(g.passed for g in graded),
                    open_attempts=tried[open_id] if (open_id := running.get(key)) else 0,
                    bar=task.bar,
                )
            )
    return listed


@router.post("/ai-tasks/{ai_task_id}/sittings")
def ai_sitting_opened(
    root: Root, user_id: UserId, ai_task_id: str, variant: str | None = None
) -> AISittingView:
    """`variant` names the planted fault to fix; none opens a build."""
    task = _task(root, ai_task_id)
    found = _variant(root, task.id, variant) if variant else None
    one = opened(AISittingStore(root), task, user_id=user_id, now=datetime.now(UTC), variant=found)
    return _view(root, one, task, user_id)


@router.get("/ai-sittings/{sitting_id}")
def ai_sitting(root: Root, user_id: UserId, sitting_id: str) -> AISittingView:
    one = owned(AISittingStore(root), sitting_id, user_id)
    return _view(root, one, _task(root, one.ai_task_id), user_id)


@router.post("/ai-sittings/{sitting_id}/attempts", status_code=202)
def ai_attempted(
    request: Request,
    root: Root,
    user_id: UserId,
    sitting_id: str,
    body: AISubmission,
) -> AIAttempt:
    """Stores the attempt and grades it after the response: a hidden grading
    takes minutes, and the page reads the sitting until the grading lands."""
    grader: Grader | None = request.app.state.ai_grader
    if grader is None:
        raise HTTPException(503, "this engine names no model server, so it grades no AI task")
    store = AISittingStore(root)
    one = owned(store, sitting_id, user_id)
    named = _task(root, one.ai_task_id)
    transport: Transport | None = request.app.state.ai_transport
    if named.generation is not None and transport is None:
        raise HTTPException(503, "this engine reaches no hosted model, which this AI task names")
    attempt = submitted(
        store,
        sitting_id,
        body.code,
        body.set,
        user_id=user_id,
        now=datetime.now(UTC),
        decides=_decides(root, named, one),
    )
    harnessed = harness_task(named, AITaskStore(root).cases(named.id))
    generator = None
    if named.generation is not None and transport is not None:
        generator = recorded(root, transport, named.generation, _now, ai_attempt_id=attempt.id)
    # on the grading thread: `api/README.md`, Routes that wait
    queue: GradingQueue = request.app.state.grading
    queue.submit(partial(graded_in_turn, store, harnessed, attempt, grader, _now, generator))
    return attempt


@router.post("/ai-sittings/{sitting_id}/decision")
def ai_decided(
    root: Root, user_id: UserId, sitting_id: str, body: AIDecisionAnswer
) -> AISittingView:
    store = AISittingStore(root)
    task = _task(root, owned(store, sitting_id, user_id).ai_task_id)
    decided(
        store,
        sitting_id,
        body.keep,
        body.model_dump(exclude={"keep"}),
        decides=_decides(root, task, owned(store, sitting_id, user_id)),
        user_id=user_id,
        now=datetime.now(UTC),
    )
    return _view(root, owned(store, sitting_id, user_id), task, user_id)


@router.post("/ai-sittings/{sitting_id}/end")
def ai_sitting_ended(root: Root, user_id: UserId, sitting_id: str) -> AISittingView:
    one = ended(AISittingStore(root), sitting_id, user_id=user_id, now=datetime.now(UTC))
    return _view(root, one, _task(root, one.ai_task_id), user_id)


def _task(root: Database, ai_task_id: str) -> AITask:
    found = [t for t in AITaskStore(root).tasks() if t.id == ai_task_id]
    if not found:
        raise HTTPException(404, f"no AI task {ai_task_id}")
    return found[0]


def _measure(root: Database, task: AITask) -> AIDecisionMeasure | None:
    """The task's key for its design decision, where landing measured one."""
    stage = DECISIONS.get(task.interface)
    found = [m for m in AITaskStore(root).measures(task.id) if m.stage == stage]
    return found[-1] if found else None


def _variant(root: Database, ai_task_id: str, variant_id: str) -> AITaskVariant:
    found = [v for v in AITaskStore(root).variants(ai_task_id) if v.id == variant_id]
    if not found:
        raise HTTPException(404, f"no planted fault {variant_id} on AI task {ai_task_id}")
    return found[0]


def _decides(root: Database, task: AITask, one: AISitting) -> str | None:
    # a fix asks no design decision: the learner did not choose its stages
    if one.ai_task_variant_id is not None:
        return None
    found = _measure(root, task)
    return found.stage if found else None


def _served(root: Database, task: AITask, variant: AITaskVariant | None) -> AIServedTask:
    cases = AITaskStore(root).cases(task.id)
    hidden: dict[str, int] = {}
    for c in cases:
        if c.set is AISet.HIDDEN:
            hidden[c.slice] = hidden.get(c.slice, 0) + 1
    return AIServedTask(
        id=task.id,
        kind=task.kind.value,
        setting=task.setting,
        metric=task.metric,
        metric_params=task.metric_params,
        interface_params=task.interface_params,
        bar=task.bar,
        floors=task.floors,
        token_budget=task.token_budget,
        index_budget=task.index_budget,
        documents=[AIDocument(id=id, text=task.documents[id]) for id in sorted(task.documents)],
        visible=[
            AIVisibleCase(id=c.id, input=c.input, expected=c.expected, slice=c.slice)
            for c in sorted(cases, key=lambda c: c.id)
            if c.set is AISet.VISIBLE
        ],
        hidden_counts=dict(sorted(hidden.items())),
        # a fix starts from the planted fault's code
        starter=variant.code if variant else STARTER,
    )


def _view(root: Database, one: AISitting, task: AITask, user_id: str) -> AISittingView:
    store = AISittingStore(root)
    now = datetime.now(UTC)
    attempts = store.attempts(user_id, one.id)
    gradings = store.gradings(user_id, one.id)
    by_attempt = {g.ai_attempt_id: g for g in gradings}
    running = {a.id for a in pending(attempts, gradings, now)}
    reference = None
    if one.ended_at is not None:
        found = reference_scores(AITaskStore(root).gradings(task.id))
        if found is not None:
            reference = AIReference(
                score=found.score, slice_scores=found.slice_scores, under_floor=found.under_floor
            )
    variant = _variant(root, task.id, one.ai_task_variant_id) if one.ai_task_variant_id else None
    return AISittingView(
        sitting=one,
        task=_served(root, task, variant),
        attempts=[
            AIGraded(attempt=a, grading=by_attempt.get(a.id), running=a.id in running)
            for a in attempts
        ],
        hidden_left=max(0, one.hidden_gradings - hidden_used(attempts, gradings, now)),
        reference=reference,
        decision=_decision(store, one, None if variant else _measure(root, task), user_id),
        fault=_fault(variant, gradings),
    )


def _fault(variant: AITaskVariant | None, gradings: list[AIAttemptGrading]) -> AIFault | None:
    if variant is None:
        return None
    # withheld until then: the slice would say where to look
    if not any(g.set is AISet.HIDDEN and g.fault is None for g in gradings):
        return AIFault(slice=None, score=None, slice_score=None)
    return AIFault(
        slice=variant.slice,
        score=variant.score,
        slice_score=variant.slice_scores.get(variant.slice),
    )


def _decision(
    store: AISittingStore, one: AISitting, measure: AIDecisionMeasure | None, user_id: str
) -> AIDecisionView | None:
    if measure is None:
        return None
    answers = store.decisions(user_id, one.id)
    return AIDecisionView(
        stage=measure.stage,
        answer=answers[0] if answers else None,
        # withheld while the sitting runs: it would say which stage pays
        measure=measure if one.ended_at is not None else None,
    )

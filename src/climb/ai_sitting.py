"""A learner's sitting on an AI task: opening it, submitting to it, grading a
submission through the harness, and what the page reads. `api/ai-sitting.md`."""

import logging
from collections.abc import Callable, Sequence
from datetime import datetime, timedelta
from queue import Queue
from threading import Lock, Thread

from climb_harness import AITask as HarnessTask
from climb_harness import Generator, Grading, Launch, Models, grade
from climb_harness.grade import CAP_SECONDS
from climb_harness.stages import MAX_STAGES

from climb.ids import new_id
from climb.log import AISittingStore
from climb.schema import (
    AIAblation,
    AIAttempt,
    AIAttemptGrading,
    AICaseResult,
    AIDecision,
    AIGrading,
    AISet,
    AISitting,
    AITask,
    AITaskStatus,
    AITaskVariant,
    Component,
)
from climb.sitting import Missing, Refused

LOGGER = logging.getLogger(__name__)

# hidden gradings a practice sitting allows, until the first sittings set it:
# `api/ai-sitting.md`
HIDDEN_GRADINGS = 3

# a grading still unanswered this long after its submission was lost with the
# process running it: the harness's cap on each of its runs, and a margin
LOST_AFTER = timedelta(seconds=CAP_SECONDS * (1 + MAX_STAGES)) + timedelta(minutes=5)

# the attempt's `generate` calls are answered by the generator, where its task
# names a hosted model
type Grader = Callable[[HarnessTask, str, AISet, Generator | None], Grading]


def graders(launch: Launch, models: Models) -> Grader:
    def graded(task: HarnessTask, code: str, which: AISet, generator: Generator | None) -> Grading:
        # hidden alone: a visible run is unlimited, and ablation reruns it
        hidden = which is AISet.HIDDEN
        return grade(
            task,
            code,
            which.value,
            launch=launch,
            models=models,
            ablate=hidden,
            generator=generator,
        )

    return graded


def opened(
    store: AISittingStore,
    task: AITask,
    *,
    user_id: str,
    now: datetime,
    variant: AITaskVariant | None = None,
) -> AISitting:
    """The learner's open sitting on the task, or on its planted fault, or a
    new one."""
    variant_id = variant.id if variant else None
    running = store.running(user_id, task.id, variant_id)
    if running is not None:
        return running
    if task.status is not AITaskStatus.CREATED:
        raise Refused("this AI task is retired")
    one = AISitting(
        id=new_id(),
        user_id=user_id,
        ai_task_id=task.id,
        ai_task_variant_id=variant_id,
        started_at=now,
        hidden_gradings=HIDDEN_GRADINGS,
    )
    store.open(one)
    return one


def owned(store: AISittingStore, sitting_id: str, user_id: str) -> AISitting:
    one = store.get(sitting_id)
    # another user's sitting reads as absent, so its id says nothing
    if one is None or one.user_id != user_id:
        raise Missing(f"no AI sitting {sitting_id}")
    return one


def pending(
    attempts: Sequence[AIAttempt], gradings: Sequence[AIAttemptGrading], now: datetime
) -> list[AIAttempt]:
    """The attempts still being graded: none answered, and not lost."""
    answered = {g.ai_attempt_id for g in gradings}
    return [a for a in attempts if a.id not in answered and now - a.created_at < LOST_AFTER]


def hidden_used(
    attempts: Sequence[AIAttempt], gradings: Sequence[AIAttemptGrading], now: datetime
) -> int:
    """The hidden gradings a sitting has spent: each answered without a fault,
    and each still running. A fault or a lost grading costs nothing."""
    faulted = {g.ai_attempt_id for g in gradings if g.fault is not None}
    answered = {g.ai_attempt_id for g in gradings}
    running = {a.id for a in pending(attempts, gradings, now)}
    return sum(
        1
        for a in attempts
        if a.set is AISet.HIDDEN and a.id not in faulted and (a.id in answered or a.id in running)
    )


def submitted(
    store: AISittingStore,
    sitting_id: str,
    code: str,
    which: AISet,
    *,
    user_id: str,
    now: datetime,
    decides: str | None = None,
) -> AIAttempt:
    """`decides` names the stage the sitting's design decision is about, and
    is None where the task offers none."""
    one = owned(store, sitting_id, user_id)
    if one.ended_at is not None:
        raise Refused("this AI sitting has ended")
    attempts = store.attempts(user_id, sitting_id)
    gradings = store.gradings(user_id, sitting_id)
    # one at a time: the broker admits one run, and a grading takes minutes
    if pending(attempts, gradings, now):
        raise Refused("a grading is still running")
    if which is AISet.HIDDEN and hidden_used(attempts, gradings, now) >= one.hidden_gradings:
        raise Refused(f"this sitting allows {one.hidden_gradings} hidden gradings")
    # a hidden grading's ablation would show whether the stage pays
    if which is AISet.HIDDEN and decides and not store.decisions(user_id, sitting_id):
        raise Refused(f"decide whether to keep {decides} before the first hidden grading")
    attempt = AIAttempt(
        id=new_id(),
        user_id=user_id,
        ai_task_id=one.ai_task_id,
        ai_sitting_id=one.id,
        created_at=now,
        set=which,
        code=code,
    )
    store.submit(attempt)
    return attempt


class GradingQueue:
    """Runs each grading in turn on one thread of its own, outside the server's
    pool: `api/README.md`, Routes that wait. A daemon, so a restart does not
    wait on a grading, and the grading reads as lost."""

    def __init__(self) -> None:
        self._jobs: Queue[Callable[[], object]] = Queue()
        self._started = Lock()
        self._thread: Thread | None = None

    def submit(self, job: Callable[[], object]) -> None:
        with self._started:
            if self._thread is None:
                self._thread = Thread(target=self._work, name="grading", daemon=True)
                self._thread.start()
        self._jobs.put(job)

    def _work(self) -> None:
        while True:
            job = self._jobs.get()
            try:
                job()
            except Exception:
                # one grading's store failing leaves the queue running
                LOGGER.exception("a grading failed outside the harness")


def graded_in_turn(
    store: AISittingStore,
    task: HarnessTask,
    attempt: AIAttempt,
    grader: Grader,
    now: Callable[[], datetime],
    generator: Generator | None = None,
) -> AIAttemptGrading | None:
    """`graded`, unless the attempt waited in the queue past `LOST_AFTER`: the
    sitting already reads it as lost and took the next submission."""
    if now() - attempt.created_at >= LOST_AFTER:
        return None
    return graded(store, task, attempt, grader, now, generator)


def graded(
    store: AISittingStore,
    task: HarnessTask,
    attempt: AIAttempt,
    grader: Grader,
    now: Callable[[], datetime],
    generator: Generator | None = None,
) -> AIAttemptGrading:
    """Grades the attempt on its set and stores the grading. The sitting ends
    with its last hidden grading."""
    try:
        result = grader(task, attempt.code, attempt.set, generator)
    except Exception as failed:
        grading = AIAttemptGrading(
            id=new_id(),
            ai_attempt_id=attempt.id,
            created_at=now(),
            set=attempt.set,
            score=0.0,
            slice_scores={},
            under_floor=[],
            passed=False,
            fault=f"{type(failed).__name__}: {failed}"[:2000],
        )
        store.graded(grading)
        return grading
    cases = None
    if result.cases is not None:
        cases = [
            AICaseResult(
                case_id=c.id,
                answer=list(c.answer),
                score=c.score,
                error=c.error,
                tokens=c.tokens,
                over_budget=c.over_budget,
            )
            for c in result.cases
        ]
    grading = AIAttemptGrading(
        id=new_id(),
        ai_attempt_id=attempt.id,
        created_at=now(),
        set=attempt.set,
        score=result.score,
        slice_scores=result.slice_scores,
        under_floor=list(result.under_floor),
        passed=result.passed,
        error=result.error[:4000] if result.error else None,
        cases=cases,
        tokens=result.tokens,
        most_tokens=result.most_tokens,
        index_tokens=result.index_tokens,
        over_budget=result.over_budget,
        ablations=[
            AIAblation(
                stage=a.stage,
                score=a.score,
                score_low=a.score_change[0],
                score_high=a.score_change[1],
                cost_low=a.cost_change[0],
                cost_high=a.cost_change[1],
                earned=a.earned,
                error=a.error[:4000] if a.error else None,
            )
            for a in result.ablations
        ],
    )
    store.graded(grading)
    if attempt.set is AISet.HIDDEN:
        sitting = store.get(attempt.ai_sitting_id)
        attempts = store.attempts(attempt.user_id, attempt.ai_sitting_id)
        gradings = store.gradings(attempt.user_id, attempt.ai_sitting_id)
        if (
            sitting is not None
            and hidden_used(attempts, gradings, now()) >= sitting.hidden_gradings
        ):
            store.end(sitting.id, now())
    return grading


def decided(
    store: AISittingStore,
    sitting_id: str,
    keep: bool,
    predicted: dict[str, float],
    *,
    decides: str | None,
    user_id: str,
    now: datetime,
) -> AIDecision:
    """Stores the learner's answer, taken once, before the first hidden
    grading: the choice, and each design's predicted score and cost."""
    one = owned(store, sitting_id, user_id)
    if decides is None:
        raise Refused("this AI task offers no design decision")
    if one.ended_at is not None:
        raise Refused("this AI sitting has ended")
    if store.decisions(user_id, sitting_id):
        raise Refused("this sitting's decision is taken")
    attempts = store.attempts(user_id, sitting_id)
    if hidden_used(attempts, store.gradings(user_id, sitting_id), now):
        raise Refused("the decision is taken before the first hidden grading")
    taken = AIDecision(
        id=new_id(),
        user_id=user_id,
        ai_task_id=one.ai_task_id,
        ai_sitting_id=one.id,
        created_at=now,
        stage=decides,
        keep=keep,
        **predicted,
    )
    store.decide(taken)
    return taken


def ended(store: AISittingStore, sitting_id: str, *, user_id: str, now: datetime) -> AISitting:
    one = owned(store, sitting_id, user_id)
    attempts = store.attempts(user_id, sitting_id)
    if pending(attempts, store.gradings(user_id, sitting_id), now):
        raise Refused("a grading is still running")
    store.end(one.id, now)
    ended_one = store.get(one.id)
    assert ended_one is not None
    return ended_one


def reference_scores(gradings: Sequence[AIGrading]) -> AIGrading | None:
    """The reference component's hidden grading at landing, shown once the
    sitting ends."""
    found = [g for g in gradings if g.component is Component.REFERENCE and g.set is AISet.HIDDEN]
    return found[0] if found else None

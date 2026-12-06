"""Running a form the user typed from memory against the template's cases.

The runner a submission uses, at the same cap: a recall executes code a user
wrote, and nothing about it is safer than a submission.
"""

import ast
from collections.abc import Iterable, Sequence
from datetime import UTC, datetime

from starlette.concurrency import run_in_threadpool

from climb import mint
from climb.caps import capped
from climb.ids import new_id
from climb.log import RecallLog, RecallPracticeLog, RunFaultLog, latest_recalls
from climb.runner import CaseRun, agrees, as_json, deciding_rule, run_async, runner
from climb.schema import (
    LADDER,
    RETURNED_KEPT,
    Card,
    CaseOutcome,
    CaseResult,
    Execution,
    Hint,
    Json,
    RecallAttempt,
    RecallPractice,
    RunKind,
    Template,
    TemplateCase,
)
from climb.sitting import DRILL_CAP_MS, Missing, Refused

DECIDED = {"timeout": CaseOutcome.TIMEOUT, "crashed": CaseOutcome.CRASHED}


async def reproduce(
    log: RecallLog,
    card_id: str,
    template: Template,
    code: str,
    hints: Sequence[Hint],
    *,
    user_id: str,
) -> RecallAttempt:
    """One reproduction: run what was typed, and record how it went. The run is
    awaited: `api/README.md`, Routes that wait."""
    at = await run_in_threadpool(admit, log, template, hints, user_id=user_id)
    args = [case.args for case in template.cases]
    ran = run_async(code, args, cap_ms=DRILL_CAP_MS)
    execution = _execution(
        template, await RunFaultLog(log.root).counted_async(user_id, RunKind.RECALL, at, ran)
    )
    return await run_in_threadpool(
        _recorded, log, user_id, card_id, template, code, hints, execution
    )


async def practise(
    log: RecallPracticeLog, card_id: str, template: Template, code: str, *, user_id: str
) -> RecallPractice:
    """One practice run after a graded recall: run and stored, and read by no
    schedule. `api/recall.md`."""
    at = await run_in_threadpool(admit, RecallLog(log.root), template, (), user_id=user_id)
    ran = run_async(code, [case.args for case in template.cases], cap_ms=DRILL_CAP_MS)
    execution = _execution(
        template, await RunFaultLog(log.root).counted_async(user_id, RunKind.RECALL, at, ran)
    )
    record = RecallPractice(
        id=new_id(),
        created_at=datetime.now(UTC),
        user_id=user_id,
        card_id=card_id,
        template_id=template.id,
        code=code,
        **execution.model_dump(),
    )
    await run_in_threadpool(log.append, record)
    return record


def admit(
    log: RecallLog,
    template: Template,
    hints: Sequence[Hint],
    *,
    user_id: str,
    now: datetime | None = None,
) -> datetime:
    """The moment a recall past its checks and the caps is taken at."""
    at = now or datetime.now(UTC)
    if not template.cases:
        raise Missing(f"template {template.slug} carries no case to check a recall against")
    # the record refuses it too; refused here, so the trainer reads a verdict
    # rather than a defect
    if tuple(hints) != LADDER[: len(hints)]:
        raise Refused(f"the hints are taken in order: {', '.join(LADDER)}")
    # before the run: a recall past the cap starts no container, as a
    # submission past it does not
    faults = RunFaultLog(log.root)
    capped(
        # a practice run starts a container as a recall does, so both count
        lambda since: (
            len(log.all(user_id, since=since))
            + len(RecallPracticeLog(log.root).all(user_id, since=since))
            + len(faults.for_user(user_id, kind=RunKind.RECALL, since=since))
        ),
        at,
        "recalls",
    )
    return at


def _recorded(
    log: RecallLog,
    user_id: str,
    card_id: str,
    template: Template,
    code: str,
    hints: Sequence[Hint],
    execution: Execution,
) -> RecallAttempt:
    record = mint.recall_attempt(
        user_id, card_id, template.id, code=code, hints=hints, execution=execution
    )
    log.append(record)
    return record


def _execution(template: Template, ran: list[CaseRun]) -> Execution:
    return Execution(
        cap_ms=DRILL_CAP_MS,
        runner=runner(),
        results=[
            CaseResult(
                # the case's position, since a template's cases are rewritten
                # whole by a re-seed and carry no key of their own
                case_id=str(position),
                outcome=outcome(one, case, unordered=template.unordered),
                elapsed_ms=one.elapsed_ms,
                error=one.error,
                returned=_returned(one, case, unordered=template.unordered),
                rule=deciding_rule(case.tolerance, unordered=template.unordered)
                if one.returned
                else None,
            )
            for position, (case, one) in enumerate(zip(template.cases, ran, strict=False))
        ],
    )


# what a wrong case returned, so the page can set it beside the expected value
def _returned(ran: CaseRun, case: TemplateCase, *, unordered: bool) -> str | None:
    if outcome(ran, case, unordered=unordered) is not CaseOutcome.WRONG:
        return None
    shown = as_json(ran.value)
    return shown if len(shown.encode()) <= RETURNED_KEPT else None


def outcome(ran: CaseRun, case: TemplateCase, *, unordered: bool) -> CaseOutcome:
    if not ran.returned:
        return DECIDED[ran.outcome]
    if agrees(settled(ran.value, unordered), settled(case.expected, unordered), case.tolerance):
        return CaseOutcome.PASSED
    return CaseOutcome.WRONG


def settled(value: Json, unordered: bool) -> Json:
    """A set answer's top level sorted, so the order two correct reproductions
    emit it in is not a difference. `content-repo/cards.md` gives why the sort
    stops there."""
    if not unordered or not isinstance(value, list):
        return value
    return sorted(value, key=as_json)


def drawn(card: Card, recalled: Iterable[RecallAttempt]) -> Template | None:
    """The template the trainer asks for: never recalled first, then least
    recently recalled. `None` where no template of this card carries cases."""
    latest = latest_recalls(recalled)
    offered = [one for one in card.templates if one.recallable]
    if not offered:
        return None
    return min(offered, key=lambda one: _staleness(latest.get(one.id)))


def signature(template: Template) -> str:
    """The line the cases call, which the trainer gives the user to type
    against. `cli/generation/test-cases.md`: the parameter order has to be
    stated somewhere."""
    for node in ast.parse(template.code).body:
        if isinstance(node, ast.FunctionDef) and node.name == "solve":
            returns = f" -> {ast.unparse(node.returns)}" if node.returns else ""
            return f"def solve({ast.unparse(node.args)}){returns}:"
    raise Missing(f"template {template.slug} defines no `solve` for a recall to answer")


def reveal(template: Template, hint: Hint) -> str:
    """What one hint gives. Each answers more of the question than the last."""
    if hint is Hint.NOTES:
        return template.notes or "This form carries no notes."
    return template.code


def _staleness(one: RecallAttempt | None) -> tuple[int, datetime]:
    # never recalled sorts ahead of every reproduction, whatever its moment
    return (1, one.created_at) if one else (0, datetime.min.replace(tzinfo=UTC))

"""The recorded checks of a lab: `docs/architecture/api/lab-checks.md`."""

import json
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, JsonValue
from sqlalchemy import ColumnElement, Connection, func, insert, select, update

from climb.calls.table import calls
from climb.ids import new_id
from climb.lab.scoring import CASES, RIGHT, Scoring
from climb.lab.steps import Busy, RequestOver, locked_clock
from climb.lab.store import owned_labs, revised
from climb.lab.system import System
from climb.lab.table import (
    lab_check_cases,
    lab_checks,
    lab_model_calls,
    lab_operations,
    lab_requests,
    lab_values,
)
from climb.schema.lab import (
    CaseFailure,
    CheckState,
    CheckStopped,
    LabCheck,
    LabCheckCase,
    QuoteMiss,
    Tier,
)
from climb.storage import Database, among

ASKED_CHARS = 200


class RecordedRequirement(BaseModel):
    """`cases` counts those that missed it. For a limit on the large model, it
    counts those that called it, and `most` is the limit."""

    text: str
    cases: int
    most: int | None


class RecordedCase(BaseModel):
    """`expected` is given where the answer was wrong. `tokens` leaves out the
    calls whose provider reported none. `asked` holds the start of each input
    that differs between the cases, once the check has ended."""

    request_id: str
    asked: list[str]
    right: bool
    missed: list[int]
    # why each wrong quote was wrong, by its field
    quotes: dict[str, QuoteMiss]
    failure: CaseFailure | None
    expected: JsonValue
    called_large: bool
    simulated_seconds: float
    tokens: dict[Tier, int]


class RecordedCheck(BaseModel):
    """A check as the lab's page reads it. `needed` is how many of `total` have
    to be right. `outdated` says that the lab's system has changed since, and
    `finished` that this check or another one of the lab passed. `started` and
    `ended` are simulated time."""

    id: str
    created_at: datetime
    state: CheckState
    stopped: CheckStopped | None
    started: float
    ended: float | None
    outdated: bool = False
    finished: bool
    right: int
    needed: int
    total: int
    requirements: list[RecordedRequirement]
    cases: list[RecordedCase]


class CheckStore:
    def __init__(self, root: Database) -> None:
        self.root = root

    def begin(
        self,
        lab_id: str,
        client_id: str,
        system: System,
        requirements: list[str],
        scoring: Scoring,
    ) -> str:
        limit = scoring.limit
        with self.root.begin() as conn:
            at = locked_clock(conn, lab_id)
            running = (lab_checks.c.lab_id == lab_id) & (lab_checks.c.state == CheckState.RUNNING)
            if conn.execute(select(lab_checks.c.id).where(running)).first():
                raise Busy(lab_id)
            check_id = new_id()
            conn.execute(
                insert(lab_checks).values(
                    id=check_id, created_at=datetime.now(UTC), lab_id=lab_id, client_id=client_id,
                    revision_id=revised(conn, lab_id, system),
                    state=CheckState.RUNNING, started=at, requirements=requirements,
                    large_model_at=limit and limit[0], large_model_cases=limit and limit[1],
                )
            )  # fmt: skip
        return check_id

    def add(self, check_id: str, position: int, case: LabCheckCase) -> None:
        with self.root.begin() as conn:
            _held(conn, check_id)
            conn.execute(
                insert(lab_check_cases).values(
                    check_id=check_id, position=position, **case.model_dump()
                )
            )

    def end(self, check_id: str, state: CheckState, stopped: CheckStopped | None = None) -> None:
        """Changes nothing on a check that has ended."""
        with self.root.begin() as conn:
            at = _held(conn, check_id)
            running = (lab_checks.c.id == check_id) & (lab_checks.c.state == CheckState.RUNNING)
            conn.execute(
                update(lab_checks).where(running).values(state=state, stopped=stopped, ended=at)
            )

    def sent(self, lab_id: str, client_id: str) -> str | None:
        """The check a repeated start answers."""
        named = (lab_checks.c.lab_id == lab_id) & (lab_checks.c.client_id == client_id)
        with self.root.connect() as conn:
            return conn.execute(select(lab_checks.c.id).where(named)).scalar()

    def read(self, lab_id: str, check_id: str | None = None) -> RecordedCheck | None:
        """The check, or the lab's latest one."""
        where = [lab_checks.c.lab_id == lab_id]
        if check_id is not None:
            where.append(lab_checks.c.id == check_id)
        with self.root.connect() as conn:
            newest = select(lab_checks.c.id).where(*where).order_by(lab_checks.c.appended.desc())
            found = conn.execute(newest.limit(1)).scalar()
            if found is None:
                return None
            check = _checks(conn, lab_checks.c.id == found)[0]
            asked = [each.request_id for each in check.cases]
            # not at each change of a running check: an input can be long
            differing = {} if check.state is CheckState.RUNNING else _asked(conn, asked)
            return _read(
                check, _seconds(conn, asked), _tokens(conn, asked), differing, _passed(conn, lab_id)
            )

    def revision_of(self, check_id: str) -> str:
        with self.root.connect() as conn:
            query = select(lab_checks.c.revision_id).where(lab_checks.c.id == check_id)
            return conn.execute(query).scalar_one()

    def of(self, user_id: str) -> list[LabCheck]:
        with self.root.connect() as conn:
            return _checks(conn, lab_checks.c.lab_id.in_(owned_labs(user_id)))


def verdict(check: RecordedCheck) -> CheckState:
    """Of a check whose every case is in."""
    held = all(each.most is None or each.cases <= each.most for each in check.requirements)
    return CheckState.PASSED if held and check.right >= check.needed else CheckState.FAILED


def _held(conn: Connection, check_id: str) -> float:
    """The clock of the lab, locked first as in every write here."""
    lab_id = conn.execute(select(lab_checks.c.lab_id).where(lab_checks.c.id == check_id)).scalar()
    if lab_id is None:
        raise RequestOver(check_id)
    return locked_clock(conn, lab_id)


def _checks(conn: Connection, *where: ColumnElement[bool]) -> list[LabCheck]:
    query = select(lab_checks).where(*where).order_by(lab_checks.c.appended)
    rows = conn.execute(query).mappings().all()
    held: dict[str, list[Any]] = {row["id"]: [] for row in rows}
    of = lab_check_cases.c
    cases = select(lab_check_cases).where(among(of.check_id, held)).order_by(of.position)
    for case in conn.execute(cases).mappings():
        held[case["check_id"]].append(case)
    return [LabCheck.model_validate({**row, "cases": held[row["id"]]}) for row in rows]


def _passed(conn: Connection, lab_id: str) -> bool:
    of = lab_checks.c
    query = select(of.id).where(of.lab_id == lab_id, of.state == CheckState.PASSED).limit(1)
    return conn.execute(query).first() is not None


def _seconds(conn: Connection, requests: list[str]) -> dict[str, float]:
    of = lab_requests.c
    query = select(of.id, of.ended - of.started).where(among(of.id, requests))
    return {request: round(seconds, 6) for request, seconds in conn.execute(query)}


def _tokens(conn: Connection, requests: list[str]) -> dict[str, dict[Tier, int]]:
    used = func.coalesce(calls.c.input_tokens, 0) + func.coalesce(calls.c.output_tokens, 0)
    query = (
        select(lab_operations.c.request_id, lab_model_calls.c.tier, func.sum(used))
        .select_from(lab_model_calls)
        .join(lab_operations, lab_operations.c.id == lab_model_calls.c.operation_id)
        .join(calls, calls.c.id == lab_model_calls.c.call_id)
        .where(among(lab_operations.c.request_id, requests))
        .group_by(lab_operations.c.request_id, lab_model_calls.c.tier)
    )
    found: dict[str, dict[Tier, int]] = defaultdict(dict)
    for request, tier, tokens in conn.execute(query):
        found[request][tier] = int(tokens)
    return found


def _asked(conn: Connection, requests: list[str]) -> dict[str, list[str]]:
    of = lab_values.c
    query = select(of.part_id, of.request_id, of.value).where(
        among(of.request_id, requests), of.part_id.is_not(None)
    )
    parts: dict[str, dict[str, str]] = defaultdict(dict)
    for part, request, value in conn.execute(query.order_by(of.appended)):
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
        parts[part][request] = text
    differing = [each for each in parts.values() if len(set(each.values())) > 1]
    return {
        request: [each[request][:ASKED_CHARS] for each in differing if request in each]
        for request in requests
    }


def _read(
    check: LabCheck,
    seconds: dict[str, float],
    tokens: dict[str, dict[Tier, int]],
    asked: dict[str, list[str]],
    finished: bool,
) -> RecordedCheck:
    cases = [
        RecordedCase(
            request_id=each.request_id,
            asked=asked.get(each.request_id, []),
            right=not each.missed,
            missed=each.missed,
            quotes=each.quotes,
            failure=each.failure,
            expected=each.expected if each.missed else None,
            called_large=each.called_large,
            simulated_seconds=seconds[each.request_id],
            tokens=tokens.get(each.request_id, {}),
        )
        for each in check.cases
    ]
    large = sum(each.called_large for each in cases)
    return RecordedCheck(
        id=check.id,
        created_at=check.created_at,
        state=check.state,
        stopped=check.stopped,
        started=check.started,
        ended=check.ended,
        finished=finished,
        right=sum(each.right for each in cases),
        needed=RIGHT,
        total=CASES,
        requirements=[
            RecordedRequirement(text=text, cases=large, most=check.large_model_cases)
            if at == check.large_model_at
            else RecordedRequirement(
                text=text, cases=sum(at in each.missed for each in cases), most=None
            )
            for at, text in enumerate(check.requirements)
        ],
        cases=cases,
    )

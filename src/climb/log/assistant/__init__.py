from datetime import datetime

from sqlalchemy import func, insert, select

from climb.log.assistant.table import assistant_turns, assisted_runs
from climb.log.table import sittings
from climb.schema.assistant import AssistantTurn
from climb.storage import Database


def turns(root: Database, *sitting_ids: str) -> list[AssistantTurn]:
    query = (
        select(assistant_turns)
        .where(assistant_turns.c.sitting_id.in_(sitting_ids))
        .order_by(assistant_turns.c.appended)
    )
    with root.connect() as conn:
        return [AssistantTurn.model_validate(dict(row)) for row in conn.execute(query).mappings()]


def append_turn(root: Database, turn: AssistantTurn) -> None:
    with root.begin() as conn:
        conn.execute(insert(assistant_turns).values(turn.model_dump()))


def reserve_run(root: Database, sitting_id: str, at: datetime) -> None:
    with root.begin() as conn:
        conn.execute(insert(assisted_runs).values(sitting_id=sitting_id, created_at=at))


def runs_since(root: Database, user_id: str, since: datetime) -> int:
    query = (
        select(func.count())
        .select_from(assisted_runs.join(sittings))
        .where(sittings.c.user_id == user_id, assisted_runs.c.created_at >= since)
    )
    with root.connect() as conn:
        return conn.execute(query).scalar_one()

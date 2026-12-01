from datetime import datetime

from sqlalchemy import ColumnElement, func, insert, or_, select

from climb.ids import new_id
from climb.log.assistant.table import (
    assistant_suggestions,
    assistant_turns,
    assisted_runs,
    suggestion_events,
)
from climb.log.table import sittings
from climb.schema.assistant import AssistantTurn, Suggestion, SuggestionAction, SuggestionEvent
from climb.storage import Database


def turns(
    root: Database, *sitting_ids: str, ai_sitting_ids: tuple[str, ...] = ()
) -> list[AssistantTurn]:
    query = (
        select(assistant_turns)
        .where(
            or_(
                assistant_turns.c.sitting_id.in_(sitting_ids),
                assistant_turns.c.ai_sitting_id.in_(ai_sitting_ids),
            )
        )
        .order_by(assistant_turns.c.appended)
    )
    with root.connect() as conn:
        return [AssistantTurn.model_validate(dict(row)) for row in conn.execute(query).mappings()]


def append_turn(root: Database, turn: AssistantTurn, suggestions: list[Suggestion]) -> None:
    with root.begin() as conn:
        conn.execute(insert(assistant_turns).values(turn.model_dump()))
        if suggestions:
            conn.execute(insert(assistant_suggestions), [one.model_dump() for one in suggestions])


def suggestions_for(root: Database, *call_ids: str) -> list[Suggestion]:
    query = (
        select(assistant_suggestions)
        .where(assistant_suggestions.c.call_id.in_(call_ids))
        .order_by(assistant_suggestions.c.appended)
    )
    with root.connect() as conn:
        return [Suggestion.model_validate(dict(row)) for row in conn.execute(query).mappings()]


def events_for(root: Database, *suggestion_ids: str) -> list[SuggestionEvent]:
    query = (
        select(suggestion_events)
        .where(suggestion_events.c.suggestion_id.in_(suggestion_ids))
        .order_by(suggestion_events.c.appended)
    )
    with root.connect() as conn:
        return [SuggestionEvent.model_validate(dict(row)) for row in conn.execute(query).mappings()]


def suggestion_in(
    root: Database, suggestion_id: str, owner: ColumnElement[bool]
) -> Suggestion | None:
    query = (
        select(assistant_suggestions)
        .join(assistant_turns)
        .where(assistant_suggestions.c.id == suggestion_id, owner)
    )
    with root.connect() as conn:
        row = conn.execute(query).mappings().first()
    return None if row is None else Suggestion.model_validate(dict(row))


def insert_suggestion(root: Database, suggestion: Suggestion, path: str, at: datetime) -> None:
    event = SuggestionEvent(
        id=new_id(),
        suggestion_id=suggestion.id,
        action=SuggestionAction.INSERTED,
        path=path,
        created_at=at,
    )
    with root.begin() as conn:
        conn.execute(insert(suggestion_events).values(event.model_dump()))


def record_run_events(root: Database, owner: ColumnElement[bool], at: datetime) -> None:
    query = (
        select(suggestion_events.c.suggestion_id)
        .select_from(suggestion_events.join(assistant_suggestions).join(assistant_turns))
        .where(suggestion_events.c.action == SuggestionAction.INSERTED, owner)
        .distinct()
        .order_by(suggestion_events.c.suggestion_id)
    )
    with root.begin() as conn:
        events = [
            SuggestionEvent(
                id=new_id(), suggestion_id=id, action=SuggestionAction.RUN, created_at=at
            ).model_dump()
            for id in conn.execute(query).scalars()
        ]
        if events:
            conn.execute(insert(suggestion_events), events)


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

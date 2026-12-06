from sqlalchemy import exists, or_, select

from climb.log.recall_table import (
    recall_attempts,
)
from climb.log.table import (
    card_runs,
    fills,
    sittings,
)
from climb.storage import Database


def acted_beyond_attempts(root: Database, user_id: str) -> bool:
    """Whether the user's log holds a sitting, a recall, a card run or a fill,
    in one query."""
    held = [
        exists().where(t.c.user_id == user_id)
        for t in (sittings, recall_attempts, card_runs, fills)
    ]
    with root.connect() as conn:
        return bool(conn.execute(select(or_(*held))).scalar())

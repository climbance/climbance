"""What a user's calls to the lab's models may use in a day:
`docs/architecture/api/lab-models.md`, The credits."""

from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, Connection, Text, case, cast, func, select

from climb.calls.table import calls
from climb.lab.hosted import MODELS
from climb.lab.models import CallRefused
from climb.lab.table import lab_model_calls
from climb.schema.lab import CheckStopped, Tier

ALLOWANCE = 10_000
PERIOD = timedelta(hours=24)
# a prompt's tokens are unknown until its reply
CHARACTERS_PER_TOKEN = 4


def afforded(conn: Connection, user_id: str, tier: Tier, read: str, now: datetime) -> None:
    """Raises `CallRefused` where the credits left do not cover what is read.
    Until the transaction ends, no other call of the user's is checked."""
    conn.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"lab.credits.{user_id}"))))
    needed = len(read) / CHARACTERS_PER_TOKEN * MODELS[tier].credits.input / 1000
    over = used(conn, user_id, now) + needed - ALLOWANCE
    if over <= 0:
        return
    said = f"The lab's {ALLOWANCE:,} credits for 24 hours do not cover this call."
    again = _returned(conn, user_id, now, over)
    if again is not None:
        # a whole minute, and none too early
        said += f" This call can be made after {again + timedelta(minutes=1):%Y-%m-%d %H:%M} UTC."
    raise CallRefused(said, stops=CheckStopped.CREDITS)


def used(conn: Connection, user_id: str, now: datetime) -> float:
    total = select(func.coalesce(func.sum(_charge()), 0.0))
    return conn.execute(total.select_from(_joined()).where(*_counted(user_id, now))).scalar_one()


def _returned(conn: Connection, user_id: str, now: datetime, over: float) -> datetime | None:
    """When enough credits are back, as the oldest calls leave the period."""
    charged = select(calls.c.created_at, _charge()).select_from(_joined())
    for sent, charge in conn.execute(
        charged.where(*_counted(user_id, now)).order_by(calls.c.created_at)
    ):
        over -= charge
        if over <= 0:
            return sent + PERIOD
    return None


def _joined():
    return lab_model_calls.join(calls, calls.c.id == lab_model_calls.c.call_id)


def _counted(user_id: str, now: datetime) -> tuple[ColumnElement[bool], ...]:
    return calls.c.user_id == user_id, calls.c.created_at > now - PERIOD


def _charge() -> ColumnElement[float]:
    """A call's credits. One that failed with no usage reported is free, and
    any other input nobody counted is estimated."""
    schema = func.coalesce(func.length(cast(lab_model_calls.c.expects, Text)), 0)
    estimate = (func.length(calls.c.prompt) + schema) / float(CHARACTERS_PER_TOKEN)
    read = case(
        (calls.c.input_tokens.is_not(None), calls.c.input_tokens),
        (calls.c.elapsed_ms.is_(None) | calls.c.response.is_not(None), estimate),
        else_=0.0,
    )
    rates = {tier: model.credits for tier, model in MODELS.items()}
    into = case({tier: rate.input for tier, rate in rates.items()}, value=lab_model_calls.c.tier)
    out = case({tier: rate.output for tier, rate in rates.items()}, value=lab_model_calls.c.tier)
    return (read * into + func.coalesce(calls.c.output_tokens, 0) * out) / 1000.0

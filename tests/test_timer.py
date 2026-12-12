from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier

import pytest
from helpers import make_problem

from climb.log import TimerStore
from climb.problems import ProblemStore
from climb.sitting import Missing, Refused
from climb.timer import pause, resume, started, stop

T0 = datetime(2026, 10, 1, 9, tzinfo=UTC)
USER = "u-4f9c2a"


@pytest.fixture
def stores(database) -> tuple[ProblemStore, TimerStore]:
    problems = ProblemStore(database)
    problems.put(make_problem("p1"))
    return problems, TimerStore(database)


def minutes(n: float) -> datetime:
    return T0 + timedelta(minutes=n)


def test_a_second_start_reaches_the_running_timer(stores):
    """A second tab finds the timer already running rather than another."""
    first = started(*stores, "p1", user_id=USER, now=T0)
    second = started(*stores, "p1", user_id=USER, now=minutes(5))

    assert second.timer.id == first.timer.id and second.elapsed_sec == 300
    assert len(stores[1].all(USER)) == 1


def test_a_pause_is_left_out_of_the_elapsed_time(stores):
    one = started(*stores, "p1", user_id=USER, now=T0).timer
    pause(stores[1], one.id, user_id=USER, now=minutes(10))
    resumed = resume(stores[1], one.id, user_id=USER, now=minutes(30))

    assert resumed.elapsed_sec == 10 * 60
    assert stop(stores[1], one.id, user_id=USER, now=minutes(40)).elapsed_sec == 20 * 60


def test_stopping_a_paused_timer_closes_the_pause(stores):
    one = started(*stores, "p1", user_id=USER, now=T0).timer
    pause(stores[1], one.id, user_id=USER, now=minutes(10))

    stopped = stop(stores[1], one.id, user_id=USER, now=minutes(30)).timer

    assert stopped.pauses[-1].until == minutes(30) and stopped.elapsed(minutes(90)) == 600


def test_a_stopped_timer_takes_no_press_and_a_start_mints_another(stores):
    one = started(*stores, "p1", user_id=USER, now=T0).timer
    stop(stores[1], one.id, user_id=USER, now=minutes(5))

    with pytest.raises(Refused, match="stopped"):
        pause(stores[1], one.id, user_id=USER, now=minutes(6))
    assert started(*stores, "p1", user_id=USER, now=minutes(7)).timer.id != one.id


def test_a_press_out_of_turn_is_refused(stores):
    one = started(*stores, "p1", user_id=USER, now=T0).timer

    with pytest.raises(Refused, match="not paused"):
        resume(stores[1], one.id, user_id=USER, now=minutes(1))
    pause(stores[1], one.id, user_id=USER, now=minutes(2))
    with pytest.raises(Refused, match="already paused"):
        pause(stores[1], one.id, user_id=USER, now=minutes(3))


def test_another_user_s_timer_reads_as_missing(stores):
    one = started(*stores, "p1", user_id=USER, now=T0).timer

    with pytest.raises(Missing, match="no timer"):
        stop(stores[1], one.id, user_id="u-b71e03", now=minutes(1))


def test_concurrent_first_starts_open_one_timer(stores):
    tabs = 4
    ready = Barrier(tabs)

    def start_in_tab(_):
        ready.wait(timeout=10)
        return started(*stores, "p1", user_id=USER).timer.id

    with ThreadPoolExecutor(max_workers=tabs) as pool:
        ids = list(pool.map(start_in_tab, range(tabs)))
    assert len(set(ids)) == 1
    assert len(stores[1].all(USER)) == 1

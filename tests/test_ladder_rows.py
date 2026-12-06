from datetime import timedelta
from random import Random

import pytest
from helpers import T0
from matching import card, seeded, template
from test_corpus_views import CODES, a_corpus, claim, match, problem, rows, solution

from climb.api.picks import ladders_corpus, logged_problems
from climb.cards import CardStore
from climb.grouping import held
from climb.ladder import Corpus
from climb.log import AttemptLog, CardRunLog, SittingStore, named
from climb.matches import MatchLog
from climb.mint import card_run
from climb.schema import Attempt, Sitting
from climb.solution_claims import load_problems
from climb.solutions import SolutionLog

USER = "u-4f9c2a"
BEGAN = T0 + timedelta(days=2)


def a_log(database, rng: Random) -> None:
    """Attempts before and after a run on the first card, and two sittings
    since it that ended with no submission."""
    named(database, USER)
    ids = [f"p{n}" for n in range(40)]
    log = AttemptLog(database)
    for n, problem_id in enumerate(rng.sample(ids, 12)):
        at = T0 + timedelta(hours=6 * n)
        solved = rng.random() < 0.5
        log.append_attempt(
            Attempt(id=f"a{n}", user_id=USER, problem_id=problem_id, finished_at=at, solved=solved)
        )
    first = CardStore(database).all()[0]
    CardRunLog(database).append(card_run(USER, first.id, [], at=BEGAN))
    for n, problem_id in enumerate(rng.sample(ids, 2)):
        at = BEGAN + timedelta(hours=n + 1)
        SittingStore(database).put(
            Sitting(
                id=f"st{n}",
                user_id=USER,
                problem_id=problem_id,
                started_at=at,
                last_active_at=at,
                ended_at=at,
            )
        )


def both(database) -> tuple[Corpus, Corpus, list, list, dict]:
    attempts = AttemptLog(database).attempts(USER)
    sittings = held(database, USER, AttemptLog(database).attempts(USER), [])
    runs = CardRunLog(database).opened(USER)
    cards = CardStore(database).all()
    named_ = logged_problems(database, attempts, sittings, runs.values())
    bounded = ladders_corpus(database, cards, attempts, sittings, named_, written=True)
    solutions = SolutionLog(database).heads()
    whole = Corpus(
        load_problems(database, solutions), solutions, MatchLog(database).matched_verdicts()
    )
    return bounded, whole, attempts, sittings, runs


def ladders(corpus: Corpus, database, attempts, sittings, runs) -> dict:
    found = {}
    for one in CardStore(database).all():
        run = runs.get(one.id)
        since = run.started_at if run else None
        found[one.slug] = corpus.ladder(one, attempts, since=since, held=sittings, now=T0)
    return found


@pytest.mark.parametrize("seed", range(3))
def test_the_bounded_ladders_are_those_of_the_whole_corpus(database, seed):
    """Each card's ladder, from the rows its queries cut, is the ladder the
    whole corpus gives: every writer tied, a run begun, problems skipped."""
    rng = Random(seed)
    a_corpus(database, rng)
    a_log(database, rng)
    bounded, whole, attempts, sittings, runs = both(database)

    assert ladders(bounded, database, attempts, sittings, runs) == ladders(
        whole, database, attempts, sittings, runs
    )


def test_a_cards_read_reads_as_many_rows_on_a_corpus_twice_the_size(database):
    """A card's fill is cut past its covering rows and `size`, so a corpus
    grown under it changes no ladder and reads no more rows."""
    held = seeded(database, card("c-a", technique=CODES[0], templates=[template("form-a")]))
    form = held[0].templates[0].id
    named(database, USER)

    def grown(prefix: str, count: int, covering: int) -> None:
        with database.begin() as conn:
            for n in range(count):
                id = f"{prefix}{n:03d}"
                rows(conn, "problems", problem(id, difficulty=["easy", "medium"][n % 2]))
                rows(conn, "solutions", solution(f"{id}-c0", id))
                rows(conn, "solution_claims", claim(f"{id}-sc", f"{id}-c0", "user", T0, [CODES[0]]))
                if n < covering:
                    rows(
                        conn,
                        "template_matches",
                        match(f"{id}-m", form, f"{id}-c0", "user", T0, True),
                    )

    grown("p", 30, covering=2)
    bounded, whole, attempts, sittings, runs = both(database)
    before = (len(bounded.problems), ladders(bounded, database, attempts, sittings, runs))
    assert before[1] == ladders(whole, database, attempts, sittings, runs)

    grown("q", 30, covering=0)
    bounded, whole, attempts, sittings, runs = both(database)

    assert (len(bounded.problems), ladders(bounded, database, attempts, sittings, runs)) == before
    assert len(bounded.problems) < 30


def corpus_of(database, held, specs: list[tuple[str, str, str, bool]]) -> None:
    """Problems by id, each with its technique, its label and whether a user
    match places it on the card's one template."""
    form = held[0].templates[0].id
    with database.begin() as conn:
        for id, code, label, covers in specs:
            rows(conn, "problems", problem(id, difficulty=label))
            rows(conn, "solutions", solution(f"{id}-c0", id))
            rows(conn, "solution_claims", claim(f"{id}-sc", f"{id}-c0", "user", T0, [code]))
            if covers:
                rows(conn, "template_matches", match(f"{id}-m", form, f"{id}-c0", "user", T0, True))


def skipped_since_a_run(database, held, *problem_ids: str) -> None:
    named(database, USER)
    CardRunLog(database).append(card_run(USER, held[0].id, [], at=BEGAN))
    for n, problem_id in enumerate(problem_ids):
        at = BEGAN + timedelta(hours=n + 1)
        SittingStore(database).put(
            Sitting(
                id=f"st{n}",
                user_id=USER,
                problem_id=problem_id,
                started_at=at,
                last_active_at=at,
                ended_at=at,
            )
        )


def test_a_covering_cut_passes_the_skipped_and_the_problems_the_selector_leaves(database):
    """The rung for a template is its first covering problem the selector
    offers and the run did not skip, however many sort ahead by id."""
    held = seeded(
        database,
        card(
            "c-a",
            technique=CODES[0],
            templates=[template("form-a")],
            selector={"technique": CODES[0], "size": 1, "difficulty": ["medium"]},
        ),
    )
    corpus_of(
        database,
        held,
        [
            ("p0", CODES[1], "medium", True),
            ("p1", CODES[1], "medium", True),
            ("p2", CODES[0], "easy", True),
            ("p3", CODES[0], "medium", True),
            ("p4", CODES[0], "medium", True),
        ],
    )
    skipped_since_a_run(database, held, "p3")
    bounded, whole, attempts, sittings, runs = both(database)

    found = ladders(bounded, database, attempts, sittings, runs)
    assert found == ladders(whole, database, attempts, sittings, runs)
    assert found["c-a"].rungs[0].problem.id == "p4"


def test_an_easy_cut_passes_the_easy_problems_the_run_skipped(database):
    """The easy rung is the first easy problem the run did not skip, past
    every medium one by id."""
    held = seeded(database, card("c-a", technique=CODES[0], templates=[template("form-a")]))
    corpus_of(
        database,
        held,
        [
            ("a0", CODES[0], "medium", True),
            *((f"a{n}", CODES[0], "medium", False) for n in range(1, 8)),
            ("e0", CODES[0], "easy", False),
            ("e1", CODES[0], "easy", False),
            ("e2", CODES[0], "easy", False),
        ],
    )
    skipped_since_a_run(database, held, "e0", "e1")
    bounded, whole, attempts, sittings, runs = both(database)

    found = ladders(bounded, database, attempts, sittings, runs)
    assert found == ladders(whole, database, attempts, sittings, runs)
    assert "e2" in [one.problem.id for one in found["c-a"].rungs]

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from runpy import run_path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from helpers import GENERATED
from sqlalchemy import select, text

from climb.problems import ProblemStore
from climb.problems.table import problems
from climb.schema import Problem, ProblemStatus, RetirementReason
from climb.schema.problem import slug_stem


def make_problem(id: str = "i1", **overrides) -> Problem:
    fields = (
        {
            "id": id,
            "title": "Two Sum",
            "statement": "Given an array, return ...",
        }
        | GENERATED
        | overrides
    )
    fields.setdefault("slug", slug_stem(fields["title"]))
    return Problem.model_validate(fields)


def test_put_and_get(database):
    store = ProblemStore(database)
    problem = make_problem()
    stored = store.put(problem)

    assert stored.slug == "two-sum"
    assert store.get("i1") == stored


def test_get_missing_is_none(database):
    assert ProblemStore(database).get("nope") is None


def test_a_stored_problem_is_not_rewritten(database):
    """`api/problems.md`: a statement that says the wrong thing is retired and a
    new problem written, so the attempts stay with what they were made
    against."""
    store = ProblemStore(database)
    store.put(make_problem(title="Two Sum"))

    with pytest.raises(ValueError, match="only its title and status move"):
        store.put(make_problem(statement="Given a set, return ..."))


def test_title_edits_and_duplicate_titles_keep_distinct_slugs(database):
    store = ProblemStore(database)
    first = store.put(make_problem("i1", title="Two Sum!"))
    second = store.put(make_problem("i2", title=" TWO / SUM "))
    assert (first.slug, second.slug) == ("two-sum", "two-sum-2")

    assert store.put(make_problem("i2", title=" TWO / SUM ")) == second

    renamed = store.put(first.model_copy(update={"title": "Find the pair"}))
    assert renamed.slug == first.slug
    assert store.get("i1") == renamed

    with pytest.raises(ValueError, match="already has a slug"):
        store.put(make_problem("i1", title="Find the pair", slug="find-the-pair"))


def test_concurrent_problem_writes_get_distinct_slugs(database):
    store = ProblemStore(database)
    with ThreadPoolExecutor(max_workers=4) as pool:
        slugs = {one.slug for one in pool.map(store.put, map(make_problem, "abcd"))}
    assert slugs == {"two-sum", "two-sum-2", "two-sum-3", "two-sum-4"}


def test_slug_migration_backfills_legacy_rows_and_leaves_assigned_slugs_on_retry(database):
    path = Path(__file__).resolve().parents[1] / "migrations" / "versions"
    migration = run_path(str(path / "20261211_30872b60f95a_problem_slugs.py"))
    store = ProblemStore(database)
    store.put(make_problem("i2"))
    store.put(make_problem("i1"))

    with database.begin() as conn:
        with Operations.context(MigrationContext.configure(conn)):
            migration["downgrade"]()
            migration["upgrade"]()
        rows = select(problems.c.id, problems.c.slug).order_by(problems.c.id)
        slugs = [("i1", "two-sum"), ("i2", "two-sum-2")]
        assert list(conn.execute(rows)) == slugs
        conn.execute(problems.update().where(problems.c.id == "i1").values(title="Find the pair"))
        conn.execute(text(migration["BACKFILL"]))
        assert list(conn.execute(rows)) == slugs


def test_only_the_status_of_a_stored_problem_moves(database):
    """Created, then retired: the one write an existing problem takes."""
    store = ProblemStore(database)
    store.put(make_problem())

    store.put(make_problem(status=ProblemStatus.RETIRED, retired_reason=RetirementReason.DEFECTIVE))

    assert store.get("i1").status is ProblemStatus.RETIRED
    assert len(store.all()) == 1


def test_a_problem_carrying_its_view_is_refused(database):
    """`concepts/invariants.md`: `techniques` is derived from the solution
    claims, and a record stored with it would be truth nothing re-derives."""
    with pytest.raises(ValueError, match="carries a view"):
        ProblemStore(database).put(make_problem(techniques=["greedy"]))


def test_writing_the_same_problem_again_is_allowed(database):
    """A run that died between two writes of one landing may write it again."""
    store = ProblemStore(database)
    store.put(make_problem())
    store.put(make_problem())

    assert len(store.all()) == 1


def test_all_on_empty_store(database):
    assert ProblemStore(database).all() == []


def test_retiring_moves_the_status_and_names_the_reason(database):
    """A defective problem leaves serving, and a bare status would leave every
    reader guessing why."""
    store = ProblemStore(database)
    store.put(make_problem())

    retired = store.retire("i1", RetirementReason.DEFECTIVE)

    assert store.get("i1") == retired
    assert (retired.status, retired.retired_reason) == (
        ProblemStatus.RETIRED,
        RetirementReason.DEFECTIVE,
    )
    assert not retired.served


def test_retiring_moves_nothing_but_the_status(database):
    """The attempts made against the problem stay with the record they were made
    against."""
    store = ProblemStore(database)
    store.put(make_problem())
    before = store.get("i1").model_dump(exclude={"status", "retired_reason"})

    store.retire("i1", RetirementReason.DEFECTIVE)

    assert store.get("i1").model_dump(exclude={"status", "retired_reason"}) == before


def test_retiring_a_retired_problem_changes_nothing(database):
    """A sitting asks about each attempt in turn, so a second mark on one
    problem is the loop repeating itself."""
    store = ProblemStore(database)
    store.put(make_problem())
    first = store.retire("i1", RetirementReason.DEFECTIVE)

    assert store.retire("i1", RetirementReason.DEFECTIVE) == first
    assert len(store.all()) == 1


def test_retiring_an_unknown_problem_is_refused(database):
    with pytest.raises(ValueError, match="no problem"):
        ProblemStore(database).retire("nope", RetirementReason.DEFECTIVE)


def test_a_problem_copying_another_configuration_than_its_call_s_is_refused(database):
    """`concepts/machine-records.md`: the table keeps the call alone, so a copy
    disagreeing with it would be lost on write rather than stored."""
    with pytest.raises(ValueError, match="copies effort"):
        ProblemStore(database).put(make_problem(effort="high"))


def test_a_problem_naming_a_call_nobody_stored_is_refused(database):
    with pytest.raises(ValueError, match="not stored"):
        ProblemStore(database).put(make_problem(call_id="call-unlogged"))


def test_a_stored_problem_reads_its_configuration_off_its_call(database):
    store = ProblemStore(database)
    store.put(make_problem())

    assert store.get("i1").model_dump(exclude={"slug"}) == make_problem().model_dump(
        exclude={"slug"}
    )

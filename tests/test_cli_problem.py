import pytest
from commands import connected, run_cli
from generating import SLOW, FakeWriter
from helpers import browsing
from matching import card, seeded, template

from climb.calls import CallLog
from climb.generation import Corpus, write_problems
from climb.outcomes import OutcomeLog
from climb.problems import KeepLog, ProblemStore
from climb.schema import ProblemDifficulty, ProblemStatus, RetirementReason, band

BUILDS = "def solve(size, seed):\n    return [list(range(size))]\n"


@pytest.fixture
def root(database, monkeypatch):
    data = connected(database, monkeypatch)
    return data


def landed(root, monkeypatch, **overrides):
    """One stored problem, written through the whole pipeline so every record a
    reader joins is there."""
    monkeypatch.setattr("climb.generation.timing.DRILL_CAP_MS", 60)
    (one,) = seeded(root, card(templates=[template("longest-valid-window", speedup=True)]))
    write_problems(
        FakeWriter(slow=SLOW, generator=BUILDS, **overrides),
        CallLog(root),
        one,
        one.templates[0],
        Corpus.at(root),
        outcomes=OutcomeLog(root),
    )
    (stored,) = ProblemStore(root).all()
    return stored


def shown(monkeypatch, *argv: str) -> None:
    run_cli(monkeypatch, "problem", *argv)


def read(monkeypatch, capsys, one) -> str:
    """The page `--retire` shows before it asks, declined."""
    answering(monkeypatch, "n")
    with pytest.raises(SystemExit):
        shown(monkeypatch, "--retire", one.id[:8])
    return capsys.readouterr().out


def test_no_flag_reads_nothing(root, monkeypatch, capsys):
    """The author problems page reads the corpus, so a bare call is gone."""
    landed(root, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch)

    assert exit_info.value.code == 2
    assert "/author/problems" in capsys.readouterr().err


def test_retiring_reads_the_problem_whole_first(root, monkeypatch, capsys):
    """The statement, the cases that decide it, and every solution written for
    it."""
    stored = landed(root, monkeypatch)

    out = read(monkeypatch, capsys, stored)

    assert f"# {stored.title} ({stored.id})" in out
    assert stored.statement in out
    # the canonical, the reference and the naive solution, each headed by its
    # role
    assert out.count("```python") == 3
    assert "### naive" in out


def test_the_page_names_what_the_run_left_and_what_it_matched(root, monkeypatch, capsys):
    """The site outcomes and the generator's own assertion are keyed to the
    problem, and are readable nowhere else."""
    stored = landed(root, monkeypatch)

    out = read(monkeypatch, capsys, stored)

    assert "displays  generator" in out
    assert "separating at" in out
    # the bound the size was searched under, which the cleared draft no longer
    # carries
    assert "up to" in out
    # nothing has read a canonical, so the view is empty rather than absent
    assert "techniques: none read" in out


def test_an_empty_corpus_says_so(root, monkeypatch, capsys):
    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, "--retire", "beef")

    assert exit_info.value.code == 0
    assert "no problem is stored" in capsys.readouterr().err


def answering(monkeypatch, reply: str | None) -> None:
    """The confirmation prompt, answered. `None` is the input closing."""

    def given(_prompt: str) -> str:
        if reply is None:
            raise EOFError
        return reply

    monkeypatch.setattr("builtins.input", given)


def test_a_confirmed_retirement_moves_the_status(root, monkeypatch, capsys):
    """The problem is read whole before the question, since the verdict is that
    this statement asks for something its cases do not decide."""
    stored = landed(root, monkeypatch)
    answering(monkeypatch, "y")

    shown(monkeypatch, "--retire", stored.id[:8])

    out = capsys.readouterr().out
    assert out.index(stored.statement) < out.index("retired: defective")
    retired = ProblemStore(root).get(stored.id)
    assert (retired.status, retired.retired_reason) == (
        ProblemStatus.RETIRED,
        RetirementReason.DEFECTIVE,
    )


@pytest.mark.parametrize("reply", ["n", "", "yes please", None])
def test_anything_but_yes_retires_nothing(root, monkeypatch, capsys, reply):
    """Every user is served the problem, so a stray key or a closed input may
    not take it away from them."""
    stored = landed(root, monkeypatch)
    answering(monkeypatch, reply)

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, "--retire", stored.id)

    assert exit_info.value.code == 0
    assert "nothing retired" in capsys.readouterr().err
    assert ProblemStore(root).get(stored.id).status is ProblemStatus.CREATED


def test_a_retired_problem_is_not_asked_about_again(root, monkeypatch, capsys):
    stored = landed(root, monkeypatch)
    ProblemStore(root).retire(stored.id, RetirementReason.DEFECTIVE)
    monkeypatch.setattr("builtins.input", lambda _prompt: pytest.fail("asked again"))

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, "--retire", stored.id)

    assert exit_info.value.code == 0
    assert "already retired: defective" in capsys.readouterr().err


def test_retiring_an_unknown_problem_says_so(root, monkeypatch, capsys):
    landed(root, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, "--retire", "beef")

    assert exit_info.value.code == 1
    assert "no problem beef" in capsys.readouterr().err


def test_retire_takes_no_second_id(root, monkeypatch, capsys):
    """`--retire` names the problem, so a positional id beside it is two answers
    to one question."""
    stored = landed(root, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, stored.id, "--retire", stored.id)

    assert exit_info.value.code == 2
    assert ProblemStore(root).get(stored.id).status is ProblemStatus.CREATED


def test_a_score_by_hand_moves_the_label_the_page_shows(root, monkeypatch, capsys):
    """The page names the generator's label beside the score's band, since the
    two disagreeing is what the rating is for."""
    stored = landed(root, monkeypatch)
    score = {ProblemDifficulty.HARD: 1000.0}.get(stored.difficulty, 2400.0)
    other = band(score)

    shown(monkeypatch, stored.id[:8], "--rate", f"{score:g}")

    out = read(monkeypatch, capsys, stored)
    assert f"{stored.difficulty} -> {other} ({score:g})" in out
    assert f"{other} ({score:g}, generator: {stored.difficulty})" in out
    assert ProblemStore(root).get(stored.id).difficulty == stored.difficulty


def test_a_rating_names_its_problem(root, monkeypatch, capsys):
    landed(root, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, "--rate", "1200")

    assert exit_info.value.code == 2


def test_a_copy_is_retired_under_its_own_reason(root, monkeypatch, capsys):
    """Its attempts stay counted, which the reason alone tells a reader."""
    stored = landed(root, monkeypatch)
    answering(monkeypatch, "y")

    shown(monkeypatch, "--retire", stored.id[:8], "--reason", "copied")

    retired = ProblemStore(root).get(stored.id)
    assert retired.retired_reason is RetirementReason.COPIED
    assert not retired.defective


def test_retiring_shows_the_problem_s_requests_before_the_question(root, monkeypatch, capsys):
    stored = landed(root, monkeypatch)
    browsing(root, "u-4f9c2a").post(
        f"/api/problems/{stored.id}/retirement-requests",
        json={"reason": "defective", "note": "Its cases decide something else."},
    ).raise_for_status()
    answering(monkeypatch, "n")

    with pytest.raises(SystemExit):
        shown(monkeypatch, "--retire", stored.id[:8])

    assert "defective: Its cases decide something else." in capsys.readouterr().out


def test_a_keep_answers_the_requests_and_leaves_the_problem_served(root, monkeypatch, capsys):
    """The keep names each request it answers, and the problem stays served."""
    stored = landed(root, monkeypatch)
    browsing(root, "u-4f9c2a").post(
        f"/api/problems/{stored.id}/retirement-requests",
        json={"reason": "defective", "note": "Its cases decide something else."},
    ).raise_for_status()

    shown(monkeypatch, "--keep", stored.id[:8], "--note", "The cases decide it.")

    out = capsys.readouterr().out
    assert "defective: Its cases decide something else." in out
    assert "kept; 1 request(s) answered" in out
    (kept,) = KeepLog(root).all()
    assert (kept.problem_id, kept.note) == (stored.id, "The cases decide it.")
    assert ProblemStore(root).get(stored.id).served


def test_a_keep_needs_its_note(root, monkeypatch, capsys):
    """A keep with no reason would answer the request with nothing to read."""
    stored = landed(root, monkeypatch)

    with pytest.raises(SystemExit) as exit_info:
        shown(monkeypatch, "--keep", stored.id[:8], "--note", " ")

    assert exit_info.value.code == 2
    assert KeepLog(root).all() == []

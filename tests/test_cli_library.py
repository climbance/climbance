import json

import pytest
from commands import run_cli

from climb.cli import library as LIBRARY
from climb.knowledge.refresh import Broken, Refreshed

BROKEN = Broken(
    module="py",
    file="core/strings.toml",
    concept="str-immutable",
    url="https://docs.example/strings",
    held="Strings are immutable sequences",
    now="",
    snapshot="2026-11-30",
)


@pytest.fixture
def content(tmp_path, monkeypatch):
    for slug in ("py", "sd"):
        (tmp_path / "modules" / slug).mkdir(parents=True)
        (tmp_path / "modules" / slug / "course.toml").write_text("")
    asked = []

    def refreshed(modules, library, on):
        asked.append([one.name for one in modules])
        return Refreshed(unchanged=["a"], changed=["b"], failed={"c": "404"}, moved=["k"])

    monkeypatch.setattr(LIBRARY, "refresh", refreshed)
    return tmp_path, asked


def test_a_refresh_prints_a_line_per_source(content, monkeypatch, capsys):
    """A failed fetch exits non-zero, after the counts are printed."""
    root, asked = content

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "library", "refresh", "--content", str(root))

    assert exit_info.value.code == 1
    assert asked == [["py", "sd"]]
    assert capsys.readouterr().out.splitlines() == [
        "3 sources: 1 unchanged, 1 changed, 1 not fetched",
        "changed  b",
        "failed   c: 404",
        "moved    read_on of k",
    ]


def test_a_refresh_of_one_module_emits_json(content, monkeypatch, capsys):
    """`--module` narrows the refresh, and `--json` prints the record."""
    root, asked = content

    with pytest.raises(SystemExit):
        run_cli(
            monkeypatch, "library", "refresh", "--content", str(root), "--module", "sd", "--json"
        )

    assert asked == [["sd"]]
    assert json.loads(capsys.readouterr().out)["failed"] == {"c": "404"}


def test_an_unknown_module_is_refused(content, monkeypatch):
    """A misspelt slug would refresh nothing and report success."""
    root, _ = content

    with pytest.raises(SystemExit) as exit_info:
        run_cli(monkeypatch, "library", "refresh", "--content", str(root), "--module", "go")

    assert exit_info.value.code == 2


def test_a_broken_quote_shows_what_it_was_and_what_is_there():
    """A quote the new snapshot no longer holds reads as nothing alike."""
    assert LIBRARY.lines(Refreshed(broken=[BROKEN]))[1:] == [
        "broken   py core/strings.toml str-immutable: https://docs.example/strings (2026-11-30)",
        "  was    Strings are immutable sequences",
        "  now    nothing alike",
    ]

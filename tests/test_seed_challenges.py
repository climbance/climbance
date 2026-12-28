import asyncio
import json
import shutil
from pathlib import Path

import pytest
from commands import connected, run_cli
from helpers import authoring

from climb.lab.challenges import ScenarioStore
from climb.lab.scoring import Scoring
from climb.lab.seed import CASES_FILE, FILE, ORDER, WrongSource, read_challenge, seed_challenges

CONTENT = Path(__file__).parents[1] / "content" / "challenges"

TOML = """
title = "Add one"
description = "A sum is wrong."
goal = "Every sum is right."
requirements = [{{ text = "One is added.", judges = "answer" }}]
output = "add"
{extra}
[inputs]
n = {n}
{more}
[[connections]]
source = "n"
worker = "add"
input = "n"
"""
REQUIRED = '[{ text = "One is added.", judges = "answer" }]'
ADD = "def run(n):\n    return n + 2\n"
CASE = "[[cases]]\ninputs = {{ n = {n} }}\nanswer = {{ number = {answer} }}\n"
CASES = "".join(CASE.format(n=n, answer=n + 1) for n in range(10))

NO_M = CASES.replace(" }\nanswer", ", m = 1 }\nanswer")


def authored(
    source: Path, slug: str = "add-one", *, code=ADD, n="3", extra="", more="", cases=CASES, **files
):
    """A challenge's folder. `files` are others in it, `__` for the dot."""
    folder = source / slug
    folder.mkdir(parents=True, exist_ok=True)
    (folder / FILE).write_text(TOML.format(n=n, extra=extra, more=more))
    (folder / "add.py").write_text(code)
    if cases is not None:
        (folder / CASES_FILE).write_text(cases)
    for name, content in files.items():
        (folder / name.replace("__", ".")).write_text(content)
    return folder


def ordered(source: Path, *slugs: str) -> None:
    (source / ORDER).write_text(f"order = {json.dumps(slugs)}")


def seeded(source: Path, database, *order: str):
    """In this order, or by slug."""
    ordered(source, *(order or sorted(each.name for each in source.iterdir() if each.is_dir())))
    return asyncio.run(seed_challenges(source, root=database))


def test_a_seeded_challenge_is_offered_and_starts_a_lab(database, tmp_path):
    authored(tmp_path)
    assert seeded(tmp_path, database).ingested == ["add-one"]
    assert seeded(tmp_path, database).unchanged == ["add-one"]

    author = authoring(database, "local")
    offered = author.get("/api/lab/scenarios").json()
    assert [each["id"] for each in offered] == ["add-one", "open-lab"]
    lab = author.post("/api/labs", json={"scenario": "add-one", "client_id": "c1"}).json()
    assert [(each["name"], each["code"]) for each in lab["workers"]] == [("add", ADD)]
    assert [(each["name"], each["text"]) for each in lab["inputs"]] == [("n", "3")]


@pytest.mark.parametrize("wrong", ["[]", '[" "]', json.dumps(["a"] * 6)])
def test_a_challenge_needs_one_to_five_requirements(database, tmp_path, wrong):
    folder = authored(tmp_path)
    toml = (folder / FILE).read_text()
    (folder / FILE).write_text(toml.replace(REQUIRED, wrong))
    (refused,) = seeded(tmp_path, database).refused
    assert "requirements" in refused.reason


def test_a_corrected_goal_reaches_a_lab_and_its_code_stays(database, tmp_path):
    folder = authored(tmp_path)
    seeded(tmp_path, database)
    author = authoring(database, "local")
    before = author.post("/api/labs", json={"scenario": "add-one", "client_id": "c1"}).json()

    corrected = (folder / FILE).read_text().replace("Every sum is right.", "Add one.")
    corrected = corrected.replace("One is added.", "Two is not.")
    authored(tmp_path, code=ADD.replace("2", "3"))
    (folder / FILE).write_text(corrected)
    assert seeded(tmp_path, database).updated == ["add-one"]

    after = author.get(f"/api/labs/{before['id']}").json()
    assert after == before | {
        "about": before["about"] | {"goal": "Add one.", "requirements": ["Two is not."]}
    }


def test_a_challenge_is_retired_with_its_folder_and_comes_back(database, tmp_path):
    authored(tmp_path)
    authored(tmp_path, "add-two")
    seeded(tmp_path, database)
    store = ScenarioStore(database)

    shutil.rmtree(tmp_path / "add-two")
    assert seeded(tmp_path, database).retired == ["add-two"]
    assert seeded(tmp_path, database).retired == []
    assert store.startable("add-two", drafts=True) is None
    assert "add-two" in store.shown()

    authored(tmp_path, "add-two")
    assert seeded(tmp_path, database).updated == ["add-two"]
    assert store.startable("add-two", drafts=False) is not None


def test_a_refused_challenge_stays_as_stored_and_the_others_are_seeded(database, tmp_path):
    authored(tmp_path)
    seeded(tmp_path, database)
    before = ScenarioStore(database).challenges()["add-one"]

    authored(tmp_path, code="def run(m):\n    return m\n")
    authored(tmp_path, "add-two")
    result = seeded(tmp_path, database)

    assert (result.ingested, result.retired) == (["add-two"], [])
    (refused,) = result.refused
    assert (
        refused.challenge == "add-one" and "input n, which its code does not have" in refused.reason
    )
    assert ScenarioStore(database).challenges()["add-one"] == before


def test_a_challenge_can_start_from_its_inputs_alone(database, tmp_path):
    folder = tmp_path / "build-it"
    folder.mkdir()
    (folder / "challenge.toml").write_text(
        'title = "a"\ndescription = "b"\ngoal = "c"\nrequirements = ["d"]\n'
        "draft = true\n\n[inputs]\nn = 3\n"
    )
    (tmp_path / "order.toml").write_text('order = ["build-it"]\n')

    assert seeded(tmp_path, database).ingested == ["build-it"]
    body = {"scenario": "build-it", "client_id": "c1"}
    author = authoring(database, "local")
    author.app.state.dev_user = "local"
    made = author.post("/api/labs", json=body).json()
    assert (made["output"], made["workers"], len(made["inputs"])) == (None, [], 1)


def test_a_sample_that_changes_its_type_alone_is_an_update(database, tmp_path):
    """Python takes 1 and true for equal."""
    authored(tmp_path, n="1")
    seeded(tmp_path, database)
    authored(tmp_path, n="true")
    assert seeded(tmp_path, database).updated == ["add-one"]


@pytest.mark.parametrize(
    ("changed", "said"),
    [
        ({"slug": "open-lab"}, "the engine's own"),
        ({"slug": "Add_One"}, "pattern"),
        ({"extra": "cases = []"}, "cases"),
        ({"extra": "names = {}"}, "names"),
        ({"extra": 'draft = "perhaps"'}, "draft"),
        ({"code": "def other(n):\n    return n\n"}, "needs a function called run"),
        ({"code": "def run(n:\n"}, "did not load"),
        ({"n": '{ file = "gone.md" }'}, "gone.md, which is not in the folder"),
        ({"n": '{ file = "../add-one/add.py" }'}, "not in the folder"),
        ({"n": '{ file = "n.csv" }', "n__csv": "1"}, "not a .md, .txt or .json file"),
        ({"n__md": "1"}, "no input reads n.md"),
        ({"n": '"\\u0000"'}, "null character"),
        ({"n": "nan"}, "cannot be kept as JSON"),
        ({"more": "m = 1", "cases": NO_M, "n": '"' + "a" * (1 << 20) + '"'}, "over the limit"),
        ({"n": ""}, "Invalid value"),
    ],
)
def test_a_wrong_challenge_is_refused_with_its_reason(database, tmp_path, changed, said):
    authored(tmp_path, **{"slug": "add-one"} | changed)
    (refused,) = seeded(tmp_path, database).refused
    assert said in refused.reason
    assert ScenarioStore(database).challenges() == {}


def test_a_challenge_holds_its_cases_and_what_each_requirement_judges(database, tmp_path):
    authored(tmp_path)
    seeded(tmp_path, database)
    stored = Scoring.model_validate(ScenarioStore(database).challenges()["add-one"].scoring)
    assert [each.judges for each in stored.judges] == ["answer"]
    assert [each.inputs for each in stored.cases] == [{"n": n} for n in range(10)]
    assert stored.missed(stored.cases[3], 4) == []
    assert stored.missed(stored.cases[3], 5) == [0]


def test_a_changed_case_is_an_update(database, tmp_path):
    authored(tmp_path)
    seeded(tmp_path, database)
    authored(tmp_path, cases=CASES.replace("number = 10 ", "number = 11 "))
    assert seeded(tmp_path, database).updated == ["add-one"]


def test_an_input_every_case_shares_is_written_once(tmp_path):
    """A case that gives the input itself uses its own value."""
    cases = '[inputs]\nn = { file = "shared.md" }\n' + CASES.replace("inputs = { n = 1 }", "")
    folder = authored(tmp_path, cases=cases, shared__md="one\n")
    held = asyncio.run(read_challenge(folder, 0)).scoring
    assert held is not None
    assert [each["inputs"]["n"] for each in held["cases"]] == [0, "one", *range(2, 10)]


@pytest.mark.parametrize(
    ("cases", "required", "said"),
    [
        (None, REQUIRED, f"there is no {CASES_FILE}"),
        (None, '["One is added."]', "only a draft can lack"),
        (CASES, '["One is added."]', "does not say what it judges"),
        (CASES, '[{ text = "a" }]', "judges one thing"),
        (CASES, '[{ text = "a", large_model_cases = 5 }]', "no requirement judges answer"),
        (CASES, '[{ text = "a", judges = "answer", large_model_cases = 5 }]', "judges one thing"),
        (CASES + CASE.format(n=10, answer=11), REQUIRED, "at most 10"),
        ("[[cases]]" + CASES.split("[[cases]]", 2)[2], REQUIRED, "at least 10"),
        (CASES.replace("n = 4 ", "m = 4 "), REQUIRED, "case 5 needs a value for each"),
        (CASES.replace("n = 4 ", "n = 4, m = 4 "), REQUIRED, "case 5 needs a value for each"),
        (CASES.replace("{ n = 4 }", "4"), REQUIRED, "cases.4.inputs"),
        (CASES.replace("number = 5 ", "text = [] "), REQUIRED, "at least 1 item"),
        (CASES.replace("answer", "output"), REQUIRED, "output"),
        ("cases = 1", REQUIRED, "valid list"),
    ],
)
def test_wrong_cases_refuse_the_challenge(database, tmp_path, cases, required, said):
    folder = authored(tmp_path, cases=cases)
    toml = (folder / FILE).read_text()
    (folder / FILE).write_text(toml.replace(REQUIRED, required))
    (refused,) = seeded(tmp_path, database).refused
    assert said in refused.reason
    assert ScenarioStore(database).challenges() == {}


def test_no_route_sends_a_case_or_what_a_requirement_judges(database, tmp_path):
    authored(tmp_path, cases=CASES.replace("number = 5 ", 'text = ["the-expected-one"] '))
    seeded(tmp_path, database)
    author = authoring(database, "local")
    lab = author.post("/api/labs", json={"scenario": "add-one", "client_id": "c1"})
    sent = [
        lab,
        *map(author.get, ("/api/lab/scenarios", "/api/labs", f"/api/labs/{lab.json()['id']}")),
    ]
    for each in sent:
        assert each.status_code == 200
        assert "add-one" in each.text
        assert not any(said in each.text for said in ("the-expected-one", "judges", "scoring"))


def test_a_folder_without_its_toml_is_refused(database, tmp_path):
    authored(tmp_path)
    (tmp_path / "empty").mkdir()
    assert [each.reason for each in seeded(tmp_path, database).refused] == [f"no {FILE}"]


def test_the_challenges_are_offered_in_the_authored_order(database, tmp_path):
    for slug in ("a", "b", "c"):
        authored(tmp_path, slug)
    seeded(tmp_path, database, "c", "a", "b")

    def offered() -> list[str]:
        return [each.id for each in ScenarioStore(database).offered(drafts=False)]

    assert offered() == ["c", "a", "b", "open-lab"]
    assert seeded(tmp_path, database, "b", "a", "c").updated == ["b", "c"]
    assert offered() == ["b", "a", "c", "open-lab"]


def test_a_challenge_the_order_leaves_out_is_refused(database, tmp_path):
    authored(tmp_path)
    authored(tmp_path, "add-two")
    (refused,) = seeded(tmp_path, database, "add-one").refused
    assert (refused.challenge, refused.reason) == ("add-two", f"{ORDER} does not name it")


@pytest.mark.parametrize(
    ("order", "said"),
    [
        (None, "holds no order.toml"),
        ('order = ["add-one", "gone"]', "names gone, which has no folder"),
        ('order = ["add-one", "add-one"]', "names add-one twice"),
        ("order = 1", "valid list"),
        ("order", "order.toml: "),
    ],
)
def test_a_wrong_order_stores_nothing(database, tmp_path, order, said):
    authored(tmp_path)
    if order is not None:
        (tmp_path / ORDER).write_text(order)
    with pytest.raises(WrongSource, match=said):
        asyncio.run(seed_challenges(tmp_path, root=database))
    assert ScenarioStore(database).challenges() == {}


@pytest.mark.parametrize(
    ("file", "content", "sample"),
    [("n__md", "one\n\n", "one\n"), ("n__txt", "one", "one"), ("n__json", "[null]", [None])],
)
def test_an_input_is_read_from_its_file(tmp_path, file, content, sample):
    """One line break ends a text file, and any other is the sample's own."""
    n = f'{{ file = "{file.replace("__", ".")}" }}'
    folder = authored(tmp_path, n=n, **{file: content, "__DS_Store": ""})
    assert asyncio.run(read_challenge(folder, 0)).inputs == {"n": sample}


def test_a_source_with_no_challenge_retires_nothing(database, tmp_path):
    authored(tmp_path / "right")
    seeded(tmp_path / "right", database)
    (tmp_path / "wrong" / "module").mkdir(parents=True)

    with pytest.raises(WrongSource):
        seeded(tmp_path / "wrong", database)
    assert not ScenarioStore(database).challenges()["add-one"].retired


def test_the_command_prints_its_summary_and_fails_on_a_refusal(
    database, tmp_path, monkeypatch, capsys
):
    connected(database, monkeypatch)
    authored(tmp_path)
    ordered(tmp_path, "add-one")
    run_cli(monkeypatch, "seed", "challenges", str(tmp_path))
    assert json.loads(capsys.readouterr().out)["ingested"] == ["add-one"]

    authored(tmp_path, code="")
    with pytest.raises(SystemExit) as refused:
        run_cli(monkeypatch, "seed", "challenges", str(tmp_path))
    assert refused.value.code == 1

    with pytest.raises(SystemExit) as missing:
        run_cli(monkeypatch, "seed", "challenges", str(tmp_path / "gone"))
    assert missing.value.code == 2


@pytest.mark.skipif(not CONTENT.is_dir(), reason="the content is private")
def test_the_authored_challenges_are_all_accepted(database):
    assert asyncio.run(seed_challenges(CONTENT, root=database)).refused == []

import json
import random
import re
from dataclasses import dataclass, field

import pytest
from climb_harness import Grading

from climb.ai_tasks import (
    AIDraftStore,
    AIOutcomeLog,
    AITaskStore,
    Fixed,
    Writing,
    families,
    gate,
    new_draft,
    sites,
    writing,
)
from climb.ai_tasks.decision import Measuring
from climb.ai_tasks.slices import CHUNK, SLICES, slices_of, split
from climb.calls import CallLog, Reply
from climb.schema import AIGate, AIWritingState


def words(n: int, count: int) -> str:
    """Letters alone, and different in every document, so no two are alike."""
    return " ".join("".join(chr(97 + d) for d in (n, i // 26, i % 26)) for i in range(count))


def plain(n: int) -> dict:
    short = f"Lunch in hall {words(n, 1)} is served at noon."
    # 8 words, then 38, so the fact starts at word 46 and crosses word 50
    fact = f"The ferry to {words(n + 7, 1)} leaves from the northern pier at dusk on weekdays."
    text = f"{short} {words(n, 38)} {fact} Tickets are sold on board."
    return {"title": f"plain {n}", "text": text, "facts": [short, fact]}


CODE_PARTS = {
    "setting": "Varrow Bay",
    "code_prefix": "KT",
    "templates": [
        {
            "text": "The {thing} showed {observed}. Fault {code} means {action}. Log it.",
            "facts": ["Fault {code} means {action}."],
        }
    ],
    "things": ["lamp", "gate"],
    "observed": ["a flicker", "a hum"],
    "actions": ["reset it", "call the depot"],
}

SPLIT_PARTS = {
    "setting": "Varrow Bay",
    "core": " ".join(["harbour"] * 30) + ".",
    "optional": ["One two.", "One two three four.", "A b c d e f g.", "A b c d e f g h i j k."],
    "fact": "The ferry to {first} sails on the night run as the {second} boat from pier {detail}.",
    "first_values": ["Ostrel", "Kinnow"],
    "second_values": ["dawn", "dusk"],
    "rests": ["Tickets are sold on board."],
}


def pair(n: int) -> list[dict]:
    base = (
        "The single fare within zone {z} of the bay is {p} credits, paid by card on the platform."
    )
    one = base.format(z=chr(65 + n), p="four on weekdays")
    two = base.format(z=chr(65 + n), p="nine on weekends")
    return [
        {"title": f"pair {n}a", "text": one, "facts": [one]},
        {"title": f"pair {n}b", "text": two, "facts": [two]},
    ]


@dataclass
class FakeSites:
    """Answers each site by its system prompt; the key site names the
    candidate whose text the query was written from."""

    written_from: dict[str, str] = field(default_factory=dict)
    corpus_calls: int = 0

    def __call__(self, **kwargs) -> Reply:
        system, content = kwargs["system"], kwargs["content"]
        if system == sites.CORPUS_SYSTEM:
            self.corpus_calls += 1
            if "code_prefix" in content:
                return Reply(text=json.dumps(CODE_PARTS), stop_reason="x")
            if "first_values" in content:
                return Reply(text=json.dumps(SPLIT_PARTS), stop_reason="x")
            if "near-duplicate" in content:
                documents = [d for i in range(2) for d in pair(self.corpus_calls * 2 + i)]
            else:
                documents = [plain(self.corpus_calls * 3 + i) for i in range(3)]
            return Reply(
                text=json.dumps({"setting": "Varrow Bay", "documents": documents}), stop_reason="x"
            )
        if system == sites.QUERIES_SYSTEM:
            document = content.split("<document>\n")[1].split("\n</document>")[0]
            queries = []
            for line in content.split("kind:\n")[1].split("\n\n")[0].splitlines():
                number, rest = line.split(". [", 1)
                kind, fact = rest.split("] ", 1)
                paraphrase = "none of the document" in kind
                query = "zzq yyx" if paraphrase else fact.replace(".", "?")
                self.written_from[query + document] = document
                queries.append({"fact": int(number), "query": query})
            return Reply(text=json.dumps({"queries": queries}), stop_reason="x")
        keys = []
        for block in content.split('<query number="')[1:]:
            number = int(block.split('"')[0])
            query = block.split(">\n", 1)[1].split("\n</query>")[0]
            shown = re.findall(r'<document id="([^"]+)">\n(.*?)\n</document>', block, re.S)
            named = next((doc for doc, text in shown if query + text in self.written_from), "none")
            keys.append({"query": number, "document": named})
        return Reply(text=json.dumps({"keys": keys}), stop_reason="x")


# each component's most tokens on one query, and on its indexing pass
SPENT = {"reference": (420, 9000), "baseline": (20, 9000)}


def graded_as(scores: dict[str, tuple[float, dict[str, float]]], drifting: bool = False):
    seen: list[int] = []

    def grade(task, code: str, which) -> Grading:
        seen.append(1)
        name = "reference" if code == "REF" else "baseline"
        score, slices = scores[name]
        drift = 0.01 * len(seen) if drifting else 0.0
        most, indexed = SPENT[name]
        over = int(task.token_budget is not None and most > task.token_budget)
        return Grading(
            which,
            score + drift,
            dict(slices),
            (),
            False,
            None,
            tokens=most / 2,
            most_tokens=most,
            index_tokens=indexed,
            over_budget=over,
        )

    return grade


SEPARATED = {
    "reference": (0.95, dict.fromkeys(SLICES, 0.95)),
    "baseline": (0.3, {**dict.fromkeys(SLICES, 0.9), "identifier": 0.0, "split": 0.0}),
}


@pytest.fixture
def few(monkeypatch):
    monkeypatch.setattr(writing, "LEAST", 1)
    monkeypatch.setattr(writing, "PLAN", (("plain", 3), ("codes", 4), ("split", 4), ("pairs", 2)))


def written(database, grade, fake=None) -> Writing:
    return Writing(
        transport=fake or FakeSites(),
        log=CallLog(database),
        drafts=AIDraftStore(database),
        tasks=AITaskStore(database),
        outcomes=AIOutcomeLog(database),
        fixed=Fixed(reference="REF", baseline="BASE", models={"embedder": "e"}),
        grade=grade,
        workers=1,
        say=lambda _line: None,
    )


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_separated_draft_lands_with_its_cases_and_gradings(database):
    """Every step passes, so the task, its cases and gradings are stored."""
    run = written(database, graded_as(SEPARATED))
    draft = run.write(new_draft(7))
    assert draft.state is AIWritingState.LANDED
    (task,) = run.tasks.tasks()
    assert task.setting == "Varrow Bay" and task.reference_code == "REF"
    assert {c.slice for c in run.tasks.cases(task.id)} == set(SLICES)
    gradings = run.tasks.gradings(task.id)
    assert len(gradings) == 8
    assert all(g.passed for g in gradings if g.component == "reference")
    assert not any(g.passed for g in gradings if g.component == "baseline")


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_landed_task_is_measured_for_its_design_decision(database):
    """Landing grades the stored reference with `rerank` kept and removed."""
    run = written(database, graded_as(SEPARATED))
    asked: list[tuple[str, str]] = []

    def measure(task, code: str, stage: str) -> dict[str, float]:
        asked.append((code, stage))
        return {
            "kept_score": 0.95,
            "removed_score": 0.9,
            "kept_cost": 21.0,
            "removed_cost": 1.0,
            "score_low": -0.08,
            "score_high": -0.02,
        }

    run.measuring = Measuring(measure)
    draft = run.write(new_draft(7))

    (found,) = run.tasks.measures(draft.ai_task_id)
    assert asked == [("REF", "rerank")]
    assert found.kept_wins


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_each_site_leaves_an_outcome_naming_the_task(database):
    """The corpus, queries and key sites each file one outcome."""
    run = written(database, graded_as(SEPARATED))
    draft = run.write(new_draft(7))
    outcomes = run.outcomes.for_writing(draft.id)
    assert sorted(o.site for o in outcomes) == ["corpus", "key", "queries"]
    assert {o.ai_task_id for o in outcomes} == {draft.ai_task_id}


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_components_scoring_alike_reject_the_draft(database):
    """A lead under two half-widths lands nothing."""
    alike = {"reference": SEPARATED["reference"], "baseline": SEPARATED["reference"]}
    draft = written(database, graded_as(alike)).write(new_draft(7))
    assert (draft.state, draft.gate) == (AIWritingState.REJECTED, AIGate.NOT_SEPARATED)


@pytest.mark.integration
@pytest.mark.usefixtures("few")
@pytest.mark.parametrize("budgets", [(419, None), (None, 8999)])
def test_a_reference_over_a_budget_rejects_the_draft(database, budgets):
    """A budget the reference cannot meet cannot be met by the interface."""
    draft = written(database, graded_as(SEPARATED)).write(new_draft(7, *budgets))
    assert (draft.state, draft.gate) == (AIWritingState.REJECTED, AIGate.OVER_BUDGET)


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_task_lands_with_its_budgets_and_each_grading_s_tokens(database):
    """The author's budgets reach the task, and the reference meets them."""
    run = written(database, graded_as(SEPARATED))
    draft = run.write(new_draft(7, 420, 9000))
    (task,) = run.tasks.tasks()
    assert draft.state is AIWritingState.LANDED
    assert (task.token_budget, task.index_budget) == (420, 9000)
    gradings = run.tasks.gradings(task.id)
    assert {(g.component, g.most_tokens, g.index_tokens) for g in gradings} == {
        ("reference", 420, 9000),
        ("baseline", 20, 9000),
    }
    assert all(g.passed for g in gradings if g.component == "reference")


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_two_gradings_that_differ_hold_the_draft(database):
    """The fault is the harness's, so the draft waits at `confirmed`."""
    draft = written(database, graded_as(SEPARATED, drifting=True)).write(new_draft(7))
    assert draft.state is AIWritingState.CONFIRMED
    assert draft.held is not None and "differ" in draft.held


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_held_draft_resumes_at_the_grading(database):
    """A resume re-pays no call before the step that held the draft."""
    fake = FakeSites()
    held = written(database, graded_as(SEPARATED, drifting=True), fake).write(new_draft(7))
    calls = fake.corpus_calls
    draft = written(database, graded_as(SEPARATED), fake).write(AIDraftStore(database).get(held.id))
    assert draft.state is AIWritingState.LANDED and fake.corpus_calls == calls


@pytest.mark.integration
@pytest.mark.usefixtures("few")
def test_a_slice_still_short_after_the_last_pass_rejects(database, monkeypatch):
    """No document yields enough cases, so the gate is `too_few`."""
    monkeypatch.setattr(writing, "LEAST", 50)
    draft = written(database, graded_as(SEPARATED)).write(new_draft(7))
    assert (draft.state, draft.gate) == (AIWritingState.REJECTED, AIGate.TOO_FEW)
    assert draft.query_passes == writing.QUERY_PASSES


def test_a_query_sharing_no_content_word_is_a_paraphrase():
    """Stopwords aside, the query and its key share nothing."""
    docs = {"d": "Lost property is kept at Cardow depot.", "e": "Trams run late."}
    assert slices_of("where do forgotten umbrellas go", "d", "Lost property is kept.", docs) == {
        "paraphrase"
    }


def test_a_code_found_in_the_key_alone_is_an_identifier():
    """A token holding a digit, in no other document."""
    docs = {"d": "Fault KT4Q7 means reset.", "e": "Fault KT4Q8 means call."}
    assert "identifier" in slices_of("what is fault KT4Q7", "d", "Fault KT4Q7 means reset.", docs)


def test_a_word_found_in_the_key_alone_is_no_identifier():
    """A rare word names a topic, not an identifier."""
    docs = {"d": "Umbrellas are kept.", "e": "Trams run."}
    assert slices_of("where are umbrellas kept", "d", "Umbrellas are kept.", docs) == {"typical"}


def test_a_near_duplicate_makes_a_distractor():
    """Another document over the trigram threshold."""
    one = "The weekday single fare within zone A is four credits paid by card."
    two = "The weekday single fare within zone A is nine credits paid by card."
    assert "distractor" in slices_of("fare in zone A", "d", one, {"d": one, "e": two})


def test_a_fact_across_the_chunk_boundary_is_split():
    """The fact starts before word 50 and ends after it."""
    fact = "The pier is nine."
    text = " ".join(["filler"] * 48) + " " + fact
    assert "split" in slices_of("pier", "d", fact, {"d": text, "e": "other words here"})


def test_the_split_keeps_each_slice_in_both_sets():
    """Stratified: a fifth of each slice is visible, the seed fixing which."""
    slices = ["a"] * 10 + ["b"] * 5
    sets = split(slices, 3, 0.2)
    assert sets == split(slices, 3, 0.2)
    assert sets[:10].count("visible") == 2 and sets[10:].count("visible") == 1


def test_the_gate_sets_the_bar_between_the_scores():
    """The bar is the midpoint, and a separating slice's floor its own."""
    found = gate.thresholds(
        (0.95, {"a": 0.95, "b": 0.95}), (0.55, {"a": 0.95, "b": 0.15}), {"a": 100, "b": 100}
    )
    assert found is not None
    assert (found.bar, found.floors["b"], found.separating) == (0.75, 0.55, ("b",))
    assert found.floors["a"] < 0.95


def test_the_gate_refuses_a_lead_inside_the_noise():
    """Two half-widths at 40 cases exceed a lead of 0.1."""
    assert gate.thresholds((0.9, {"a": 0.9}), (0.8, {"a": 0.8}), {"a": 40}) is None


def test_a_split_member_puts_its_two_values_either_side_of_the_chunk_boundary():
    """The first value sits before word 50 and the second at or after it."""
    parts = families.SplitParts.model_validate(SPLIT_PARTS)
    for text, _ in families.split_family(parts, random.Random(1), 4):
        words = text.split()
        first = next(i for i, w in enumerate(words) if w in ("Ostrel", "Kinnow"))
        second = next(i for i, w in enumerate(words) if w in ("dawn", "dusk"))
        assert first < CHUNK <= second


def test_the_coded_family_gives_every_member_its_own_code():
    """About 120 notices, of which only the carrying ones keep their facts."""
    parts = families.CodeParts.model_validate(CODE_PARTS)
    members = families.coded_family(parts, random.Random(1), 40)
    codes = {re.search(r"KT-\w+", text).group(0) for text, _ in members}
    assert len(codes) == len(members) == families.CODED
    assert sum(1 for _, facts in members if facts) == 40

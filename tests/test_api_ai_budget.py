import pytest
from climb_harness import launch_locally
from helpers import browsing
from test_api_ai_sittings import KEYWORD, USER, attempted, landed, opened

from climb.ai_sitting import graders

# KEYWORD, embedding each query first: one token per word of it
EMBEDS = "import gateway\n" + KEYWORD.replace(
    "    words = set(", "    gateway.embed([query])\n    words = set("
)


class Words:
    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[0.0] for _ in texts]

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return [0.0 for _ in documents]

    def embed_tokens(self, texts: list[str]) -> int:
        return sum(len(t.split()) for t in texts)

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        return len(documents)


def budgeted(database, budget: int):
    landed(database, token_budget=budget)
    browser = browsing(database, USER)
    browser.app.state.ai_grader = graders(launch_locally, Words())
    return browser


def hidden_of(client, code: str) -> dict:
    sitting_id = opened(client)["sitting"]["id"]
    assert attempted(client, sitting_id, code, "hidden").status_code == 202
    (graded,) = client.get(f"/api/ai-sittings/{sitting_id}").json()["attempts"]
    return graded["grading"]


@pytest.mark.parametrize(("budget", "passed"), [(3, True), (2, False)])
def test_a_submission_clearing_the_bar_passes_within_the_budget_alone(database, budget, passed):
    """Each hidden query embeds three words: a budget of two refuses it."""
    grading = hidden_of(budgeted(database, budget), EMBEDS)
    assert grading["passed"] is passed
    assert grading["most_tokens"] == 3 and grading["over_budget"] == (0 if passed else 2)


def test_a_visible_run_reports_each_case_s_tokens(database):
    client = budgeted(database, 2)
    sitting_id = opened(client)["sitting"]["id"]
    attempted(client, sitting_id, EMBEDS, "visible")

    (graded,) = client.get(f"/api/ai-sittings/{sitting_id}").json()["attempts"]

    assert [(c["tokens"], c["over_budget"]) for c in graded["grading"]["cases"]] == [
        (3, True),
        (2, False),
    ]
    assert graded["grading"]["cases"][0]["score"] == 0.0


def test_the_served_task_states_its_budget(database):
    assert opened(budgeted(database, 2))["task"]["token_budget"] == 2

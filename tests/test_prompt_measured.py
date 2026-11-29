from climb.knowledge.files import measured, model_name


def test_a_panel_model_reads_by_its_name_without_the_endpoint() -> None:
    """A learner reads the model, not the endpoint the call went through."""
    assert model_name("claude-sonnet-5-5@claude-code") == "Claude Sonnet 5.5"
    assert model_name("gpt-6.2-sol@codex-cli") == "GPT-6.2 Sol"
    assert model_name("claude-opus-5") == "Claude Opus 5"


def test_each_line_names_the_model_and_its_counts() -> None:
    """A flawed side's line counts its failures and the clean side's passes."""
    one = {"model": "claude-sonnet-5-5@claude-code"}
    by_side = {
        "clean": [{**one, "passed": True}, {**one, "passed": True}],
        "v1": [{**one, "passed": False}, {**one, "passed": True}],
    }
    assert measured(by_side, "clean") == ["Claude Sonnet 5.5: 2 of 2 answers passed the check"]
    assert measured(by_side, "v1") == [
        "Claude Sonnet 5.5: 1 of 2 answers failed the check, and 2 of 2 to the correct lines passed"
    ]

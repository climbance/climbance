from datetime import UTC, datetime, timedelta

from climb.assistant_reply import suggestions_in
from climb.schema.assistant import SuggestionAction, SuggestionEvent, SuggestionFate
from climb.suggestion_fate import fate


def test_blocks_follow_commonmark_and_keep_their_source_line():
    """Nested and indented code blocks have distinct source locations."""
    (nested, indented) = suggestions_in(
        "call", "Inline `example`.\n\n> ~~~py\n> code\n> ~~~\n\n    second\n"
    )
    assert (nested.source_line, nested.code) == (3, "code")
    assert (indented.source_line, indented.code) == (7, "second")


def test_fate_reads_only_the_file_named_by_the_insertion():
    """A snippet in another file cannot preserve a changed suggestion."""
    (suggestion,) = suggestions_in("call", "```\nvalue = 1\n```")
    at = datetime(2026, 12, 1, tzinfo=UTC)
    events = [
        SuggestionEvent(
            id="event",
            suggestion_id=suggestion.id,
            action=SuggestionAction.INSERTED,
            path="second.py",
            created_at=at,
        )
    ]
    sent = at + timedelta(seconds=1)
    assert (
        fate(suggestion, events, [(sent, {"first.py": suggestion.code})]) == SuggestionFate.CHANGED
    )
    assert fate(suggestion, events, []) == SuggestionFate.ACCEPTED

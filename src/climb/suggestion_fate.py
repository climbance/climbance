from collections.abc import Mapping, Sequence
from datetime import datetime

from climb.schema.assistant import Suggestion, SuggestionAction, SuggestionEvent, SuggestionFate


def fate(
    suggestion: Suggestion,
    events: Sequence[SuggestionEvent],
    submissions: Sequence[tuple[datetime, Mapping[str, str]]],
) -> SuggestionFate:
    inserted = next((event for event in events if event.action is SuggestionAction.INSERTED), None)
    if inserted is None:
        return SuggestionFate.REJECTED
    next_submission = next((one for one in submissions if one[0] >= inserted.created_at), None)
    if next_submission is not None and inserted.path is not None:
        _, files = next_submission
        editor = files.get(inserted.path, "").replace("\r\n", "\n")
        if inserted.path not in files or f"\n{suggestion.code}\n" not in f"\n{editor}\n":
            return SuggestionFate.CHANGED
    if any(
        event.action is SuggestionAction.RUN
        and (next_submission is None or event.created_at <= next_submission[0])
        for event in events
    ):
        return SuggestionFate.RUN
    return SuggestionFate.ACCEPTED

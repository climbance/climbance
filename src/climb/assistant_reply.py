from markdown_it import MarkdownIt

from climb.ids import new_id
from climb.schema.assistant import Suggestion

MARKDOWN = MarkdownIt("commonmark")


def suggestions_in(call_id: str, reply: str | None) -> list[Suggestion]:
    return [
        Suggestion(
            id=new_id(),
            call_id=call_id,
            source_line=token.map[0] + 1,
            code=token.content.rstrip("\n"),
        )
        for token in MARKDOWN.parse(reply or "")
        if token.type in {"fence", "code_block"} and token.map is not None
    ]

"""The model gateway: answers each call a component makes, from outside the
sandbox."""

import json
from typing import Protocol, cast


class Models(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...

    def rerank(self, query: str, documents: list[str]) -> list[float]: ...


class Gateway:
    """Answers `embed` and `rerank` from `models`, and refuses every other
    call."""

    def __init__(self, models: Models | None = None) -> None:
        self.models = models
        self.calls = 0

    def answer(self, call: object) -> dict[str, object]:
        self.calls += 1
        if self.models is None:
            return {"refused": "this grading serves no model"}
        fields = cast(dict[str, object], call) if isinstance(call, dict) else {}
        op = fields.get("op")
        if op == "embed" and (texts := _strings(fields.get("texts"))) is not None:
            return {"result": self.models.embed(texts)}
        query, documents = fields.get("query"), _strings(fields.get("documents"))
        if op == "rerank" and isinstance(query, str) and documents is not None:
            return {"result": self.models.rerank(query, documents)}
        return {"refused": f"no such call: {json.dumps(call, default=str)[:200]}"}


def _strings(value: object) -> list[str] | None:
    if not isinstance(value, list):
        return None
    items = cast(list[object], value)
    return (
        [item for item in items if isinstance(item, str)]
        if all(isinstance(item, str) for item in items)
        else None
    )

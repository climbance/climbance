"""The model gateway: answers each call a component makes, from outside the
sandbox."""

import json
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol, cast

# the most one `generate` call may ask for
GENERATE_TOKENS = 4096


class Models(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...

    def rerank(self, query: str, documents: list[str]) -> list[float]: ...

    # each by the model's own tokenizer, as the model read the texts
    def embed_tokens(self, texts: list[str]) -> int: ...

    def rerank_tokens(self, query: str, documents: list[str]) -> int: ...


@dataclass(frozen=True)
class Generated:
    text: str
    # the provider's count, input and output together
    tokens: int


# one `generate` call's request, as its canonical bytes, and the answer
type Generator = Callable[[str], Generated]


def generation_request(prompt: str, system: str, max_tokens: int) -> str:
    # sorted and compact: one call is one string, which a replay keys on
    return json.dumps(
        {"max_tokens": max_tokens, "prompt": prompt, "system": system},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )


class Gateway:
    """Answers `embed` and `rerank` from `models` and `generate` from
    `generator`, each reply with the tokens it spent, and refuses every other
    call."""

    def __init__(self, models: Models | None = None, generator: Generator | None = None) -> None:
        self.models = models
        self.generator = generator
        self.calls = 0

    def answer(self, call: object) -> dict[str, object]:
        self.calls += 1
        fields = cast(dict[str, object], call) if isinstance(call, dict) else {}
        op = fields.get("op")
        if op == "generate":
            return self._generated(fields)
        if self.models is None:
            return {"refused": "this grading serves no model"}
        if op == "embed" and (texts := _strings(fields.get("texts"))) is not None:
            return {"result": self.models.embed(texts), "tokens": self.models.embed_tokens(texts)}
        query, documents = fields.get("query"), _strings(fields.get("documents"))
        if op == "rerank" and isinstance(query, str) and documents is not None:
            scores = self.models.rerank(query, documents)
            return {"result": scores, "tokens": self.models.rerank_tokens(query, documents)}
        return {"refused": f"no such call: {json.dumps(call, default=str)[:200]}"}

    def _generated(self, fields: dict[str, object]) -> dict[str, object]:
        if self.generator is None:
            return {"refused": "this grading serves no generation model"}
        prompt, system, most = fields.get("prompt"), fields.get("system"), fields.get("max_tokens")
        if not (isinstance(prompt, str) and isinstance(system, str) and type(most) is int):
            return {"refused": "generate takes a prompt, a system prompt and max_tokens"}
        if not 0 < most <= GENERATE_TOKENS:
            return {"refused": f"max_tokens is 1 to {GENERATE_TOKENS}"}
        # a provider's failure propagates: a fault of the grading, not a score
        generated = self.generator(generation_request(prompt, system, most))
        result = {"text": generated.text, "tokens": generated.tokens}
        return {"result": result, "tokens": generated.tokens}


def _strings(value: object) -> list[str] | None:
    if not isinstance(value, list):
        return None
    items = cast(list[object], value)
    return (
        [item for item in items if isinstance(item, str)]
        if all(isinstance(item, str) for item in items)
        else None
    )

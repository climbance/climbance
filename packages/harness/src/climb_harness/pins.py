"""The local models' pins, importable without the `local` extra."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Pin:
    name: str
    # over every file of the model's snapshot, the tokenizer's among them
    digest: str


EMBEDDER = Pin(
    "BAAI/bge-small-en-v1.5", "9002f600edcf32abe11727ca9e91ffcc7fafee6cb6604679d96663b052c53988"
)
RERANKER = Pin(
    "Xenova/ms-marco-MiniLM-L-6-v2",
    "296cf7c9b9222b9d2911be1e77b1855be1d4ff9f786e7fc651df02756de27c86",
)

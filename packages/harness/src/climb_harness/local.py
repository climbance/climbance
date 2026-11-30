"""The gateway's local models: an embedder and a reranker, each pinned by the
hash of its files. Needs the `local` extra, which has no wheels past 3.14.
`python -m climb_harness.local <cache-dir> <port> [host]` serves them."""

import hashlib
import sys
from pathlib import Path

from fastembed import TextEmbedding
from fastembed.rerank.cross_encoder import TextCrossEncoder

from climb_harness.pins import EMBEDDER, RERANKER, Pin
from climb_harness.serve import server

# a fixed count: the bytes a response carries are measured at one
# (`sandbox/README.md`)
THREADS = 1


class PinMoved(Exception):
    pass


def snapshot_digest(directory: Path) -> str:
    files = hashlib.sha256()
    for path in sorted(p for p in directory.rglob("*") if p.is_file()):
        files.update(path.relative_to(directory).as_posix().encode() + b"\0")
        files.update(hashlib.sha256(path.read_bytes()).digest())
    return files.hexdigest()


def _checked(model: TextEmbedding | TextCrossEncoder, pin: Pin) -> None:
    # the directory the model was loaded from, which fastembed names privately
    found = snapshot_digest(Path(model.model._model_dir))
    if found != pin.digest:
        raise PinMoved(f"{pin.name} loaded as {found}, pinned as {pin.digest}")


class LocalModels:
    def __init__(self, cache_dir: Path, embedder: Pin = EMBEDDER, reranker: Pin = RERANKER) -> None:
        self.embedder = TextEmbedding(embedder.name, cache_dir=str(cache_dir), threads=THREADS)
        self.reranker = TextCrossEncoder(reranker.name, cache_dir=str(cache_dir), threads=THREADS)
        _checked(self.embedder, embedder)
        _checked(self.reranker, reranker)

    def embed(self, texts: list[str]) -> list[list[float]]:
        # one text a batch: a batch's padding could move another text's floats
        return [v.tolist() for v in self.embedder.embed(texts, batch_size=1)]

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return [float(s) for s in self.reranker.rerank(query, documents, batch_size=1)]

    # the attention mask: a batch pads each text to the longest, and the
    # tokenizer truncates as the model does
    def embed_tokens(self, texts: list[str]) -> int:
        return sum(sum(e.attention_mask) for e in self.embedder.model.tokenize(texts))

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        pairs = [(query, d) for d in documents]
        return sum(sum(e.attention_mask) for e in self.reranker.model.tokenize(pairs))


def main() -> None:
    cache_dir, port, *host = sys.argv[1:]
    server(LocalModels(Path(cache_dir)), int(port), *host).serve_forever()


if __name__ == "__main__":
    main()

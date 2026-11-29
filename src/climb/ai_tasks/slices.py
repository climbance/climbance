"""The parts of a retrieval task code decides, deterministic on any machine:
the slices, the key site's candidates and the split.
`cli/ai-task-generation/README.md` gives each rule."""

import math
import random
import re
from collections import Counter

# the baseline's words per chunk, which `split` is read against
CHUNK = 50
# trigram Jaccard over which another document is a near-duplicate of the key
NEAR_DUPLICATE = 0.5
CANDIDATES = 10
SLICES = ("typical", "paraphrase", "identifier", "distractor", "split")
# a case in several slices counts in the first: a family's members are
# near-duplicates by construction, so a coded or split case is a distractor too
PRECEDENCE = ("identifier", "split", "distractor", "paraphrase", "typical")
STOP = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "can",
        "do",
        "does",
        "for",
        "from",
        "has",
        "have",
        "how",
        "i",
        "if",
        "in",
        "is",
        "it",
        "its",
        "may",
        "me",
        "must",
        "my",
        "no",
        "not",
        "of",
        "on",
        "or",
        "our",
        "should",
        "so",
        "than",
        "that",
        "the",
        "their",
        "them",
        "then",
        "there",
        "these",
        "they",
        "this",
        "to",
        "was",
        "we",
        "what",
        "when",
        "where",
        "which",
        "while",
        "who",
        "why",
        "will",
        "with",
        "you",
        "your",
    }
)

type Documents = dict[str, str]


def tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def content(text: str) -> set[str]:
    return {t for t in tokens(text) if t not in STOP}


def trigrams(text: str) -> set[tuple[str, ...]]:
    words = tokens(text)
    return {tuple(words[i : i + 3]) for i in range(len(words) - 2)}


def jaccard(a: set[tuple[str, ...]], b: set[tuple[str, ...]]) -> float:
    return len(a & b) / len(a | b) if a | b else 0.0


def fact_span(document: str, fact: str) -> tuple[int, int] | None:
    """The first and last word index the fact covers, or None where the
    document does not hold it verbatim."""
    at = document.find(fact)
    if at < 0:
        return None
    first = len(document[:at].split())
    return first, first + len(fact.split()) - 1


def slices_of(query: str, key: str, fact: str, documents: Documents) -> set[str]:
    """Every slice the case falls in; `typical` where none."""
    found: set[str] = set()
    text = documents[key]
    if not content(query) & content(text):
        found.add("paraphrase")
    elsewhere = {t for other, body in documents.items() if other != key for t in tokens(body)}
    # a token holding a digit: a word found in one document alone is a topic
    if any(
        any(c.isdigit() for c in t) and t not in elsewhere
        for t in set(tokens(query)) & set(tokens(text))
    ):
        found.add("identifier")
    own = trigrams(text)
    if any(
        jaccard(own, trigrams(body)) > NEAR_DUPLICATE
        for other, body in documents.items()
        if other != key
    ):
        found.add("distractor")
    span = fact_span(text, fact)
    if span is not None and span[0] // CHUNK != span[1] // CHUNK:
        found.add("split")
    return found or {"typical"}


def slice_of(query: str, key: str, fact: str, documents: Documents) -> str:
    found = slices_of(query, key, fact, documents)
    return next(name for name in PRECEDENCE if name in found)


def candidates(query: str, key: str, documents: Documents, seed: int) -> list[str]:
    """The documents a keyword ranking puts first, the key added where it
    left the key out, shuffled by the draft's seed."""
    asked = content(query)
    counts = {
        doc: Counter(t for t in tokens(body) if t not in STOP) for doc, body in documents.items()
    }
    frequency = Counter(t for c in counts.values() for t in c)
    n = len(documents)
    mean = sum(sum(c.values()) for c in counts.values()) / n

    def bm25(doc: str) -> float:
        c, length = counts[doc], sum(counts[doc].values())
        score = 0.0
        for term in asked:
            if tf := c[term]:
                idf = math.log(1 + (n - frequency[term] + 0.5) / (frequency[term] + 0.5))
                score += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * length / mean))
        return score

    ranked = sorted(documents, key=lambda doc: (-bm25(doc), doc))[:CANDIDATES]
    if key not in ranked:
        ranked[-1] = key
    random.Random(f"{seed}:{query}").shuffle(ranked)
    return ranked


def split(slice_of: list[str], seed: int, visible_share: float) -> list[str]:
    """Each case's set, visible or hidden, stratified by slice."""
    sets = ["hidden"] * len(slice_of)
    rng = random.Random(seed)
    for name in sorted(set(slice_of)):
        members = [i for i, one in enumerate(slice_of) if one == name]
        rng.shuffle(members)
        for i in members[: round(len(members) * visible_share)]:
            sets[i] = "visible"
    return sets

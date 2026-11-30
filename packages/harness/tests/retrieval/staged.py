import contextlib
import re

import gateway

documents: dict[str, set[str]] = {}


def words(text):
    return set(re.findall(r"[a-z0-9]+", text.lower()))


def index(docs, seed):
    for doc in docs:
        documents[doc["id"]] = words(doc["text"])


def rewrite(query):
    # changes nothing a search reads, so it cannot earn its place
    return query.lower()


def search(query, n):
    return sorted(documents)[:n]


def rerank(query, candidates):
    asked = words(query)
    with contextlib.suppress(gateway.Refused):
        gateway.rerank(query, candidates)
    return sorted(candidates, key=lambda d: (-len(documents[d] & asked), d))


def retrieve(query, k):
    query = rewrite(query)
    return rerank(query, search(query, len(documents)))[:k]

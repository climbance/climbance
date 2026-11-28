import re

STOP = {"a", "the", "to", "for", "how", "what", "does", "is", "be", "when", "why", "and", "of"}
documents: dict[str, set[str]] = {}


def words(text):
    # letters alone: an identifier such as E4012 leaves only its E
    return {w for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP and len(w) > 1}


def stem(word):
    return word[:5]


def index(docs, seed):
    for doc in docs:
        documents[doc["id"]] = {stem(w) for w in words(doc["text"])}


def retrieve(query, k):
    asked = {stem(w) for w in words(query)}
    ranked = sorted(documents, key=lambda d: (-len(documents[d] & asked), d))
    return ranked[:k]

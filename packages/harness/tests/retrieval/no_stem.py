import re

STOP = {"a", "the", "to", "for", "how", "what", "does", "is", "be", "when", "why", "and", "of"}
documents: dict[str, set[str]] = {}


def words(text):
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP}


def stem(word):
    # whole words: "tomatoes" no longer meets "tomato"
    return word


def index(docs, seed):
    for doc in docs:
        documents[doc["id"]] = {stem(w) for w in words(doc["text"])}


def retrieve(query, k):
    asked = {stem(w) for w in words(query)}
    ranked = sorted(documents, key=lambda d: (-len(documents[d] & asked), d))
    return ranked[:k]

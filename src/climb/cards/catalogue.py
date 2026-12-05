"""Topic identifiers for browsing and diversifying card suggestions."""

from enum import StrEnum


class CardTopic(StrEnum):
    SEARCHING = "searching-ordering"
    STRUCTURES = "data-structures"
    GRAPHS = "graphs-trees"
    DP = "dynamic-programming"
    SEQUENCES = "sequences-strings"
    OTHER = "other"


_FAMILIES = {
    CardTopic.SEARCHING: (
        "binary-search",
        "sorting",
        "backtracking",
        "greedy",
        "divide-and-conquer",
        "recursion",
    ),
    CardTopic.STRUCTURES: ("hashing", "heap", "linked-list", "stack", "trie"),
    CardTopic.GRAPHS: (
        "breadth-first-search",
        "depth-first-search",
        "shortest-path",
        "topological-sort",
        "tree-traversal",
        "binary-tree",
        "binary-search-tree",
        "union-find",
    ),
    CardTopic.DP: ("dynamic-programming",),
    CardTopic.SEQUENCES: (
        "two-pointers",
        "sliding-window",
        "prefix-sum",
        "string-matching",
        "intervals",
    ),
}

_TOPIC_BY_FAMILY = {family: topic for topic, families in _FAMILIES.items() for family in families}


def catalogue_topic(slug: str, family: str) -> CardTopic:
    # Prim teaches a minimum spanning tree algorithm that uses a heap.
    if slug == "prim":
        return CardTopic.GRAPHS
    return _TOPIC_BY_FAMILY.get(family, CardTopic.OTHER)

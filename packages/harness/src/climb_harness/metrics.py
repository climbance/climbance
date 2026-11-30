from collections.abc import Callable, Sequence

from climb_harness.extraction import Field, f1, outcomes

type Metric = Callable[[Sequence[str], Sequence[str]], float]


def recall_at_k(k: int) -> Metric:
    def recall(answer: Sequence[str], expected: Sequence[str]) -> float:
        found = set(answer[:k]) & set(expected)
        return len(found) / len(set(expected))

    return recall


def mrr() -> Metric:
    def reciprocal_rank(answer: Sequence[str], expected: Sequence[str]) -> float:
        for rank, item in enumerate(answer, start=1):
            if item in expected:
                return 1 / rank
        return 0.0

    return reciprocal_rank


def field_f1(schema: Sequence[Field]) -> Metric:
    def score(answer: Sequence[str], expected: Sequence[str]) -> float:
        return f1(outcomes(schema, answer, expected))

    return score


# the fixed list: a task names one of these, never code of its own
METRICS: dict[str, Callable[..., Metric]] = {
    "recall_at_k": recall_at_k,
    "mrr": mrr,
    "field_f1": field_f1,
}


def metric(name: str, **params: int | Sequence[Field]) -> Metric:
    if name not in METRICS:
        raise ValueError(f"unknown metric {name!r}; the harness offers {sorted(METRICS)}")
    return METRICS[name](**params)

import ast
from pathlib import Path

import pytest
from climb_harness import metrics
from climb_harness.metrics import metric


def test_recall_counts_the_relevant_items_within_k():
    """Recall at k is the share of relevant items in the first k."""
    assert metric("recall_at_k", k=2)(["a", "b", "c"], ["c", "b"]) == 0.5


def test_mrr_reads_the_first_relevant_rank():
    """One over the rank of the first relevant item, or zero."""
    assert metric("mrr")(["x", "a", "b"], ["b", "a"]) == 0.5
    assert metric("mrr")(["x"], ["a"]) == 0.0


def test_a_metric_outside_the_fixed_list_is_refused():
    """A task names a metric from the harness's fixed list."""
    with pytest.raises(ValueError, match="unknown metric"):
        metric("accuracy")


def test_the_harness_imports_no_engine_code():
    """The published grader is this package alone: it imports no `climb`."""
    package = Path(metrics.__file__).parent
    imported = {
        name.split(".")[0]
        for path in package.glob("*.py")
        for node in ast.walk(ast.parse(path.read_text()))
        for name in (
            [a.name for a in node.names]
            if isinstance(node, ast.Import)
            else [node.module or ""]
            if isinstance(node, ast.ImportFrom)
            else []
        )
    }
    assert "climb" not in imported

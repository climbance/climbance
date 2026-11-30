"""The test files a commit's staged paths reach, for the pre-commit hook.

A staged module selects each test importing it or a package above it, which
catches a re-export. A test importing only a sibling is skipped: the design
witness's runs would cost the hook half a minute. Paths come on standard input.
"""

import re
import sys
from pathlib import Path

TESTS = Path("tests")
# the API's and the records' shapes are pinned by snapshot tests that import
# neither package by the name a change touches
SNAPSHOTS = {
    "climb.api": ["tests/test_api_openapi.py"],
    "climb.schema": ["tests/test_schema_additive.py", "tests/test_api_openapi.py"],
}


def modules(path: str) -> list[str]:
    """The module a path holds, and each package above it but `climb`."""
    parts = list(Path(path).with_suffix("").parts)
    if len(parts) < 3 or parts[:2] != ["src", "climb"] or not path.endswith(".py"):
        return []
    if parts[-1] == "__init__":
        parts.pop()
    return [".".join(parts[1:end]) for end in range(3, len(parts) + 1)]


def related(paths: list[str]) -> list[str]:
    packages = {one for path in paths for one in modules(path)}
    selected = {
        p for p in paths if p.startswith("tests/test_") and p.endswith(".py") and Path(p).exists()
    }
    for name in packages:
        selected.update(SNAPSHOTS.get(name, []))
    if packages:
        pattern = re.compile(
            r"\b(?:from|import)\s+(" + "|".join(re.escape(p) for p in packages) + r")(?![\w.])"
        )
        for test in TESTS.glob("test_*.py"):
            if pattern.search(test.read_text()):
                selected.add(str(test))
    return sorted(selected)


if __name__ == "__main__":
    sys.stdout.write("".join(f"{one}\n" for one in related(sys.stdin.read().split())))

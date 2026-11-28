"""The entry process of an AI task's run, inside the sandbox.

Imports nothing from the package, since the AI task image carries this file
alone. Standard input holds one header line, then one line per case's input.
Standard output holds one line per case: its answer, or the error it raised.
"""

import json
import sys
import traceback
from types import ModuleType
from typing import Any

COMPONENT = "<component>"


def load(code: str) -> ModuleType:
    module = ModuleType("component")
    exec(compile(code, COMPONENT, "exec"), module.__dict__)
    return module


def failure() -> str:
    return traceback.format_exc(limit=-3)


def retrieval(component: ModuleType, header: dict[str, Any], inputs: list[str]) -> None:
    k = header["params"]["k"]
    component.index(header["documents"], header["seed"])
    for query in inputs:
        try:
            answer = [str(item) for item in component.retrieve(query, k)]
            line: dict[str, Any] = {"answer": answer}
        except Exception:
            line = {"error": failure()}
        print(json.dumps(line), flush=True)


INTERFACES = {"retrieval": retrieval}


def main() -> None:
    header = json.loads(sys.stdin.readline())
    inputs = [json.loads(line)["input"] for line in sys.stdin]
    try:
        component = load(header["code"])
        INTERFACES[header["interface"]](component, header, inputs)
    except Exception:
        print(json.dumps({"fatal": failure()}), flush=True)


if __name__ == "__main__":
    main()

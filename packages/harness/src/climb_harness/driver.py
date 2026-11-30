"""The entry process of an AI task's run, inside the sandbox.

Imports nothing from the package, since the AI task image carries this file
alone. Standard input holds the header line, then the gateway's answers.
Standard output holds the gateway's calls, the indexing pass's tokens, and one
line per case: its answer, or the error it raised.
"""

import json
import os
import sys
import traceback
from types import ModuleType
from typing import IO, Any, cast

COMPONENT = "<component>"


class Refused(Exception):
    pass


class Channel:
    """The run's own streams, taken from the component: a print of its own
    would otherwise land among the gateway's calls."""

    def __init__(self) -> None:
        # the current case's model inputs: texts embedded, documents reranked
        self.cost = 0
        # the tokens the gateway counted on the current case's calls
        self.tokens = 0
        self.out: IO[str] = os.fdopen(os.dup(1), "w")
        self.into: IO[str] = os.fdopen(os.dup(0), "r")
        os.dup2(2, 1)
        devnull = os.open(os.devnull, os.O_RDONLY)
        os.dup2(devnull, 0)
        os.close(devnull)

    def send(self, line: dict[str, Any]) -> None:
        self.out.write(json.dumps(line) + "\n")
        self.out.flush()

    def call(self, op: str, **args: object) -> object:
        self.send({"call": {"op": op, **args}})
        reply = json.loads(self.into.readline() or '{"refused": "the gateway closed"}')
        if "refused" in reply:
            raise Refused(reply["refused"])
        self.tokens += int(reply.get("tokens", 0))
        return reply["result"]


def gateway_module(channel: Channel) -> ModuleType:
    """`import gateway` in a component: the one way out of the sandbox."""
    module = ModuleType("gateway")

    def embed(texts: list[str]) -> list[list[float]]:
        channel.cost += len(texts)
        return cast(list[list[float]], channel.call("embed", texts=[str(t) for t in texts]))

    def rerank(query: str, documents: list[str]) -> list[float]:
        channel.cost += len(documents)
        scores = channel.call("rerank", query=str(query), documents=[str(d) for d in documents])
        return cast(list[float], scores)

    def generate(prompt: str, system: str = "", max_tokens: int = 1024) -> str:
        reply = cast(
            dict[str, Any],
            channel.call("generate", prompt=str(prompt), system=str(system), max_tokens=max_tokens),
        )
        channel.cost += int(reply["tokens"])
        return str(reply["text"])

    module.__dict__.update(embed=embed, rerank=rerank, generate=generate, Refused=Refused)
    return module


def load(code: str) -> ModuleType:
    module = ModuleType("component")
    exec(compile(code, COMPONENT, "exec"), module.__dict__)
    return module


def failure() -> str:
    return traceback.format_exc(limit=-3)


def retrieval(component: ModuleType, header: dict[str, Any], channel: Channel) -> None:
    k = header["params"]["k"]
    component.index(header["documents"], header["seed"])
    channel.send({"indexed": channel.tokens})
    for query in header["inputs"]:
        channel.cost = channel.tokens = 0
        try:
            answer = [str(item) for item in component.retrieve(query, k)]
            line: dict[str, Any] = {"answer": answer}
        except Exception:
            line = {"error": failure()}
        channel.send({**line, "cost": channel.cost, "tokens": channel.tokens})


def extraction(component: ModuleType, header: dict[str, Any], channel: Channel) -> None:
    component.prepare(header["schema"], header["seed"])
    for document in header["inputs"]:
        channel.cost = channel.tokens = 0
        try:
            answer = component.extract(document)
            # serialised here: a value JSON cannot carry fails its own case
            line: dict[str, Any] = {"answer": json.loads(json.dumps(answer))}
        except Exception:
            line = {"error": failure()}
        channel.send({**line, "cost": channel.cost, "tokens": channel.tokens})


INTERFACES = {"retrieval": retrieval, "extraction": extraction}


def unchanged_query(query: str) -> str:
    return query


def candidates_in_order(query: str, candidates: list[Any]) -> list[Any]:
    return candidates


def fields_unchanged(document: str, fields: dict[str, Any]) -> dict[str, Any]:
    return fields


def reply_unchanged(document: str, reply: str, error: str) -> str:
    return reply


# each removable stage's identity, per interface. Kept in step with
# `stages.STAGES`, since this file imports nothing from the package
IDENTITIES: dict[str, dict[str, Any]] = {
    "retrieval": {"rewrite": unchanged_query, "rerank": candidates_in_order},
    "extraction": {"verify": fields_unchanged, "repair": reply_unchanged},
}


def main() -> None:
    header = json.loads(sys.stdin.readline())
    channel = Channel()
    sys.modules["gateway"] = gateway_module(channel)
    try:
        component = load(header["code"])
        if stage := header.get("ablate"):
            # the component looks a stage up by name per call: this removes it
            setattr(component, stage, IDENTITIES[header["interface"]][stage])
        INTERFACES[header["interface"]](component, header, channel)
    except Exception:
        channel.send({"fatal": failure()})


if __name__ == "__main__":
    main()

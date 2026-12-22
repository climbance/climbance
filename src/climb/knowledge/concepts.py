"""A module written by concept: docs/authoring/concepts.md."""

import re
import tomllib
from pathlib import Path
from typing import Any

from climb.schema import Concept

DERIVED = ("lesson", "level", "detail", "misconception_text")
HEADING = re.compile(r"^##\s+(.+?)\s*$", re.M)


def read_concepts(base: Path, unread: list[str]) -> dict[str, dict[str, Any]]:
    concepts: dict[str, dict[str, Any]] = {}
    for path in sorted((base / "concepts").glob("*/*.toml")):
        try:
            raws = tomllib.loads(path.read_text()).get("concept", [])
        except tomllib.TOMLDecodeError as error:
            unread.append(f"concepts/{path.parent.name}/{path.name}: {error}")
            continue
        for concept in raws:
            concept["_file"] = f"concepts/{path.parent.name}/{path.name}"
            if concept["id"] in concepts:
                unread.append(f"concept {concept['id']}: duplicate id")
            concepts[concept["id"]] = concept
    return concepts


def read_empty(base: Path) -> list[dict[str, Any]]:
    """Each level a subtopic's concept file records as holding no concept."""
    found: list[dict[str, Any]] = []
    for path in sorted((base / "concepts").glob("*/*.toml")):
        try:
            raws = tomllib.loads(path.read_text()).get("empty", [])
        except tomllib.TOMLDecodeError:
            continue  # read_concepts reports the file
        found += [one | {"_file": f"concepts/{path.parent.name}/{path.name}"} for one in raws]
    return found


def derive(where: str, raw: dict[str, Any], concepts: dict[str, dict[str, Any]]) -> list[str]:
    """Fill a question's derived fields from its concept, in place."""
    name = raw.get("concept")
    if name is None:
        return []
    at = f"{where}:{raw.get('id', '?')}"
    if name not in concepts:
        return [f"{at}: unknown concept {name}"]
    if restated := [field for field in DERIVED if field in raw]:
        return [f"{at}: {field} is derived from concept {name}" for field in restated]
    concept = concepts[name]
    # a choice's letter to the misconception it embodies, by its stable id
    unknown: list[str] = []
    found: dict[str, str] = {}
    for letter, ref in raw.get("misconception", {}).items():
        other, wrong = owner(ref, name)
        held = {m["id"]: m["text"] for m in concepts.get(other, {}).get("misconceptions", [])}
        if wrong in held:
            found[letter] = held[wrong]
        else:
            unknown.append(f"{at}: no misconception {wrong} in concept {other}")
    if unknown:
        return sorted(unknown)
    if found:
        raw["misconception_text"] = found
    raw["lesson"] = concept["taught_by"]
    raw["level"] = concept["level"]
    raw["detail"] = {"mechanism": concept["claim"], "pitfalls": texts(concept)}
    return []


def owner(ref: str, name: str) -> tuple[str, str]:
    """The concept and the id a choice's `misconception` names: `id` for the
    question's own concept, `concept#id` for another."""
    other, _, wrong = ref.rpartition("#")
    return (other or name, wrong)


def texts(concept: dict[str, Any]) -> list[str]:
    return [m["text"] for m in concept["misconceptions"]]


def stored(raw: dict[str, Any], *, id: str, module_id: str) -> Concept:
    return Concept.model_validate(
        {
            "id": id,
            "module_id": module_id,
            "slug": raw.get("id"),
            "level": raw.get("level"),
            "claim": raw.get("claim"),
            "source": sources(raw),
        }
    )


def sources(concept: dict[str, Any]) -> list[str]:
    found = concept.get("source", [])
    return [found] if isinstance(found, str) else list(found)


def rendered(slug: str, text: str, concepts: dict[str, dict[str, Any]]) -> str:
    """The lesson as served: an intro from its headings, then the authored
    sections, then the mistakes and links of the concepts it teaches."""
    taught = [c for c in concepts.values() if c["taught_by"].split("#")[0] == slug]
    if not taught:
        return text
    intro = f"This lesson covers {_listed(HEADING.findall(text))}."
    mistakes = "".join(f"- Wrong: {m}\n" for c in taught for m in texts(c))
    urls = dict.fromkeys(url for c in taught for url in sources(c))
    links = "".join(f"- [{_label(url)}]({url})\n" for url in urls)
    return (
        f"{intro}\n\n{text.rstrip()}\n\n## Common mistakes\n\n{mistakes}\n## Go deeper\n\n{links}"
    )


def _listed(items: list[str]) -> str:
    lowered = [item[0].lower() + item[1:] if item[:1].isupper() else item for item in items]
    if len(lowered) < 2:
        return "".join(lowered)
    return ", ".join(lowered[:-1]) + " and " + lowered[-1]


def _label(url: str) -> str:
    # "#the-while-statement" reads "The while statement"
    page, _, anchor = url.partition("#")
    if anchor.startswith("page="):
        # a PDF's fragment is a number, so the site and the file name the source
        parts = page.split("://", 1)[-1].rstrip("/").split("/")
        file = parts[-1].removesuffix(".pdf")
        return f"{parts[0].removeprefix('www.')} {file}, page {anchor[5:]}"
    words = anchor or page.rstrip("/").rsplit("/", 1)[-1].removesuffix(".html")
    return words.replace("-", " ").capitalize()

"""Generate the views in `docs/architecture/README.md`, each flow's sequence
diagram and each machine's state diagram in the page it names, and the
journeys' table in `journeys/README.md`, from `docs/architecture/model.toml`,
and check them.

    python3 tools/model_views.py write   # rewrite the views
    python3 tools/model_views.py check   # fail on a stale view, a broken model,
                                         # or a source file without one owner
"""

import re
import subprocess
import sys
import textwrap
import tomllib
from collections.abc import Callable
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs" / "architecture"
OWNED = [
    "src/climb",
    "packages/core/src",
    "packages/editor/src",
    "web/src",
    "native/src",
    "native/editor",
    "native/plugins",
    "native/app.json",
]
MODEL = DOCS / "model.toml"
README = DOCS / "README.md"
BEGIN = "<!-- generated from model.toml by `just model-views`, never edited -->"
END = "<!-- end of the generated views -->"
FLOW_BEGIN = "<!-- generated from model.toml by `just model-views`, never edited: the flow -->"
FLOW_END = "<!-- end of the generated flow -->"
MACHINE_BEGIN = "<!-- generated from model.toml by `just model-views`, never edited: states -->"
MACHINE_END = "<!-- end of the generated states -->"
SCREENS = DOCS / "core-package" / "screens.md"
JOURNEYS = DOCS / "journeys" / "README.md"
JOURNEYS_BEGIN = "<!-- generated from model.toml by `just model-views`: the journeys -->"
JOURNEYS_END = "<!-- end of the generated journeys -->"
KINDS = {"person", "system", "container", "library", "component"}
ACCESS = {"reads", "writes"}


def load() -> dict:
    return tomllib.loads(MODEL.read_text())


def relation_problems(model: dict, ids: list[str]) -> list[str]:
    found = []
    kinds = {e["id"]: e["kind"] for e in model["element"]}
    for r in model["relation"]:
        found += [f"a relation names `{r[end]}`" for end in ("from", "to") if r[end] not in ids]
        if r.get("access") not in ACCESS:
            found.append(f"the relation from `{r['from']}` to `{r['to']}` lacks `access`")
        # C4 names what a relation runs over between containers, not inside one
        outer = "component" not in (kinds.get(r["from"]), kinds.get(r["to"]))
        if outer and not r.get("technology"):
            found.append(f"the relation from `{r['from']}` to `{r['to']}` lacks `technology`")
    return found


def sources() -> list[str]:
    # untracked files count, so a new file fails the suite before it is staged
    listed = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", *OWNED],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return [f for f in listed.stdout.splitlines() if (ROOT / f).is_file()]


def owner_problems(model: dict, files: list[str]) -> list[str]:
    found = []
    globs = {e["id"]: e.get("src", []) for e in model["element"]}
    for f in files:
        path = PurePosixPath(f)
        owner = [i for i, gs in globs.items() if any(path.full_match(g) for g in gs)]
        if not owner:
            found.append(f"`{f}` is named by no element's `src`")
        elif len(owner) > 1:
            found.append(f"`{f}` is named by the `src` of {', '.join(f'`{o}`' for o in owner)}")
    for i, gs in globs.items():
        found += [
            f"`{i}` names `{g}` in `src`, which matches no file"
            for g in gs
            if not any(PurePosixPath(f).full_match(g) for f in files)
        ]
    return found


def inventory(heading: str, text: str) -> list[str]:
    table = text.split(f"## {heading}\n", 1)[1].split("\n## ", 1)[0]
    lines = [line for line in table.splitlines() if line.startswith("|")]
    rows = [line.strip().strip("|").split("|")[0].strip() for line in lines]
    return [row for row in rows if row not in ("Screen", "Act", "---")]


def journey_problems(model: dict, ids: list[str], screens: list[str], acts: list[str]) -> list[str]:
    found = []
    flows = {f["id"] for f in model.get("flow", [])}
    journeys = model.get("journey", [])
    apart = model.get("journeys", {}).get("apart", [])
    for j in journeys:
        fields = (("screens", screens), ("acts", acts), ("flows", flows), ("components", ids))
        for field, known in fields:
            found += [
                f"journey `{j['id']}` names `{n}` in `{field}`, which is not one"
                for n in j.get(field, [])
                if n not in known
            ]
    met = {n for j in journeys for n in j.get("screens", []) + j.get("acts", [])}
    found += [
        f"`{n}` is in no journey and not apart"
        for n in screens + acts
        if n not in met and n not in apart
    ]
    found += [f"`{n}` is apart and in a journey" for n in apart if n in met]
    found += [f"`{n}` is apart and in no inventory" for n in apart if n not in screens + acts]
    return found


def machine_problems(model: dict) -> list[str]:
    found = []
    for m in model.get("machine", []):
        states, moves = m["states"], m["transitions"]
        pairs = [(t["from"], t["to"]) for t in moves]
        found += [
            f"machine `{m['id']}` names `{t[end]}`, which is no state of it"
            for t in moves
            for end in ("from", "to")
            if t[end] not in states
        ]
        found += [
            f"machine `{m['id']}` lists the transition from `{a}` to `{b}` twice"
            for a, b in sorted({pair for pair in pairs if pairs.count(pair) > 1})
        ]
        # the first state is where a reading starts, and every other is moved to
        reached = {b for _, b in pairs}
        found += [
            f"machine `{m['id']}` has no transition to `{state}`"
            for state in states[1:]
            if state not in reached
        ]
    return found


def problems(model: dict) -> list[str]:
    found = []
    elements = [model["engine"], *model["element"]]
    ids = [e["id"] for e in elements]
    found += [f"`{i}` is defined twice" for i in sorted({i for i in ids if ids.count(i) > 1})]
    for e in model["element"]:
        if e["kind"] not in KINDS:
            found.append(f"`{e['id']}` has kind `{e['kind']}`")
        if (e["kind"] == "component") != ("container" in e):
            found.append(f"`{e['id']}` names a container, or lacks one, against its kind")
        elif "container" in e and e["container"] not in ids:
            found.append(f"`{e['id']}` sits in `{e['container']}`, which is not an element")
    found += relation_problems(model, ids)
    pairs = {(r["from"], r["to"]) for r in model["relation"]}
    for f in model.get("flow", []):
        found += [
            f"flow `{f['id']}` step {n} has no relation from `{s['from']}` to `{s['to']}`"
            for n, s in enumerate(f["steps"], 1)
            if (s["from"], s["to"]) not in pairs
        ]
    found += machine_problems(model)
    text = SCREENS.read_text()
    found += journey_problems(model, ids, inventory("Screens", text), inventory("Acts", text))
    for e in elements + model.get("flow", []) + model.get("machine", []) + model.get("journey", []):
        path = DOCS / e["doc"]
        if not path.is_file():
            found.append(f"`{e['id']}` cites `{e['doc']}`, which does not exist")
            continue
        text = path.read_text()
        if "section" not in e:  # the file documents this element alone
            continue
        if not re.search(rf"^#{{2,3}} {re.escape(e['section'])}$", text, re.M):
            found.append(f"`{e['id']}` cites a section `{e['doc']}` lacks: {e['section']}")
        elif "bullet" in e and f"**{e['bullet']}" not in re.sub(r"\s+", " ", text):
            found.append(f"`{e['id']}` cites a bullet `{e['doc']}` no longer holds: {e['bullet']}")
    return found


def label(text: str) -> str:
    return text.replace("`", "").replace('"', "#quot;")


def key(element_id: str) -> str:
    return element_id.replace("-", "_")  # a hyphen in a Mermaid id reads as the start of an edge


def node(e: dict) -> str:
    return f'{key(e["id"])}["{label(e["name"])}<br/>{label(e["role"])}"]'


def said(r: dict) -> str:
    return f"{r['label']} [{r['technology']}]" if "technology" in r else r["label"]


def edge(source: str, target: str, text: str, reads: bool) -> str:
    return f'    {key(source)} {"-.->" if reads else "-->"}|"{label(text)}"| {key(target)}'


def joined(after: dict[str, set[str]], source: str, target: str) -> bool:
    seen, todo = {source}, [source]
    while todo:
        for n in after.get(todo.pop(), ()):
            if n == target:
                return True
            if n not in seen:
                seen.add(n)
                todo.append(n)
    return False


def edges(model: dict, shown: set[str], owner: dict[str, str]) -> list[str]:
    # a relation reaching a hidden element is drawn at the element holding it,
    # unless a path of relations between shown elements already joins that pair

    def up(element_id: str) -> str:
        while element_id not in shown:
            element_id = owner[element_id]
        return element_id

    after: dict[str, set[str]] = {}
    for r in model["relation"]:
        if {r["from"], r["to"]} <= shown:
            after.setdefault(r["from"], set()).add(r["to"])
    labels: dict[tuple[str, str], list[str]] = {}
    reads: dict[tuple[str, str], bool] = {}
    for r in model["relation"]:
        pair = (up(r["from"]), up(r["to"]))
        mapped = pair != (r["from"], r["to"])
        if pair[0] == pair[1] or (mapped and joined(after, *pair)):
            continue
        if said(r) not in labels.setdefault(pair, []):
            labels[pair].append(said(r))
        reads[pair] = reads.get(pair, True) and r["access"] == "reads"
    return [edge(s, t, "; ".join(texts), reads[s, t]) for (s, t), texts in labels.items()]


def owners(model: dict) -> dict[str, str]:
    engine = model["engine"]["id"]
    return {e["id"]: e.get("container", engine) for e in model["element"]}


def context(model: dict) -> list[str]:
    outside = [e for e in model["element"] if e["kind"] in ("person", "system")]
    shown = {model["engine"]["id"], *(e["id"] for e in outside)}
    lines = ["flowchart TB", "    " + node(model["engine"])]
    lines += ["    " + node(e) for e in outside]
    return lines + edges(model, shown, owners(model))


def containers(model: dict) -> list[str]:
    engine = model["engine"]
    lines = ["flowchart TB"]
    outside = [e for e in model["element"] if e["kind"] in ("person", "system")]
    inside = [e for e in model["element"] if e["kind"] in ("container", "library")]
    lines += ["    " + node(e) for e in outside]
    lines.append(f'    subgraph {key(engine["id"])}["{label(engine["name"])}"]')
    lines += ["        " + node(e) for e in inside]
    lines.append("    end")
    shown = {e["id"] for e in outside + inside}
    return lines + edges(model, shown, owners(model))


def components(model: dict, container: dict) -> list[str]:
    parts = [e for e in model["element"] if e.get("container") == container["id"]]
    ids = {e["id"] for e in parts}
    owner = owners(model)
    level = {e["id"] for e in model["element"] if e["kind"] != "component"} | ids
    touching = [r for r in model["relation"] if r["from"] in ids or r["to"] in ids]
    near = {end if end in level else owner[end] for r in touching for end in (r["from"], r["to"])}
    near -= ids | {container["id"]}
    lines = ["flowchart TB"]
    lines += ["    " + node(e) for e in model["element"] if e["id"] in near]
    lines.append(f'    subgraph {key(container["id"])}["{label(container["name"])}"]')
    lines += ["        " + node(e) for e in parts]
    lines.append("    end")
    return lines + edges({**model, "relation": touching}, ids | near, owner)


def sequence(model: dict, flow: dict) -> list[str]:
    names = {e["id"]: e["name"] for e in [model["engine"], *model["element"]]}
    labels = {(r["from"], r["to"]): said(r) for r in model["relation"]}
    lines = ["sequenceDiagram"]
    seen: list[str] = []
    for s in flow["steps"]:
        seen += [end for end in (s["from"], s["to"]) if end not in seen]
    lines += [f"    participant {key(i)} as {label(names[i])}" for i in seen]
    for s in flow["steps"]:
        text = label(labels[(s["from"], s["to"])]).replace(";", "#59;")
        lines.append(f"    {key(s['from'])}->>{key(s['to'])}: {text}")
    return lines


def state_diagram(machine: dict) -> list[str]:
    lines = ["stateDiagram-v2"]
    lines += [f'    state "{state.replace("_", " ")}" as {state}' for state in machine["states"]]
    lines.append(f"    [*] --> {machine['states'][0]}")
    lines += [f"    {t['from']} --> {t['to']}: {label(t['on'])}" for t in machine["transitions"]]
    return lines


def views(model: dict) -> str:
    block = [
        BEGIN,
        "",
        "## Views",
        "",
        "A dashed arrow reads and leaves its target unchanged. A solid arrow writes,",
        "or starts a run.",
        "",
        "The engine's context: who uses it and what it reaches outside itself.",
        "",
        "```mermaid",
        *context(model),
        "```",
        "",
        "The engine's containers: what runs on its own, and what each talks to.",
        "",
        "```mermaid",
        *containers(model),
        "```",
    ]
    for container in model["element"]:
        if any(e.get("container") == container["id"] for e in model["element"]):
            block += [
                "",
                f"The {container['name']}'s components, and what each reads and writes.",
                "",
                "```mermaid",
                *components(model, container),
                "```",
            ]
    block += ["", END]
    return "\n".join(block)


def rendered(text: str, model: dict) -> str:
    if BEGIN in text:
        head, rest = text.split(BEGIN, 1)
        return head + views(model) + rest.split(END, 1)[1]
    head, rest = text.split("\n## ", 1)  # the views open the file, before its first section
    return f"{head}\n{views(model)}\n\n## {rest}"


def drawn(text: str, model: dict, flow: dict) -> str:
    head, rest = text.split(FLOW_BEGIN, 1)
    block = [FLOW_BEGIN, "", "```mermaid", *sequence(model, flow), "```", "", FLOW_END]
    return head + "\n".join(block) + rest.split(FLOW_END, 1)[1]


def charted(text: str, machine: dict) -> str:
    head, rest = text.split(MACHINE_BEGIN, 1)
    block = [MACHINE_BEGIN, "", "```mermaid", *state_diagram(machine), "```", "", MACHINE_END]
    return head + "\n".join(block) + rest.split(MACHINE_END, 1)[1]


def cell(names: list[str]) -> str:
    return "; ".join(names) or "none"


def journeys(model: dict) -> str:
    block = [
        JOURNEYS_BEGIN,
        "",
        "| Journey | Starts | Ends | Screens | Acts | Flows | Components |",
        "|---|---|---|---|---|---|---|",
    ]
    for j in model.get("journey", []):
        components = [f"`{c}`" for c in j.get("components", [])]
        flows = [f"`{f}`" for f in j.get("flows", [])]
        name = f"[{j['name']}]({PurePosixPath(j['doc']).name})"
        row = [name, j["starts"], j["ends"], cell(j["screens"]), cell(j["acts"])]
        row += [cell(flows), cell(components)]
        block.append("| " + " | ".join(row) + " |")
    apart = model.get("journeys", {}).get("apart", [])
    unreached = ", ".join(apart) or "none"
    # wrapped: the list grows past the docs' prose width
    line = textwrap.fill(f"The screens and acts in no journey: {unreached}.", 79)
    block += ["", line, "", JOURNEYS_END]
    return "\n".join(block)


def listed(text: str, model: dict) -> str:
    head, rest = text.split(JOURNEYS_BEGIN, 1)
    return head + journeys(model) + rest.split(JOURNEYS_END, 1)[1]


def main(command: str) -> int:
    model = load()
    found = problems(model)
    found += owner_problems(model, sources())
    if found:  # a view drawn from a broken model would raise or mislead
        for line in found:
            sys.stderr.write(f"model views: {line}\n")
        return 1
    pages: dict[Path, Callable[[str], str]] = {
        README: lambda text: rendered(text, model),
        JOURNEYS: lambda text: listed(text, model),
    }
    for flow in model.get("flow", []):
        path = DOCS / flow["doc"]
        if FLOW_BEGIN not in path.read_text():
            found.append(f"flow `{flow['id']}`: `{flow['doc']}` has no place marked for it")
            continue
        pages[path] = lambda text, flow=flow: drawn(text, model, flow)  # bound per flow
    for machine in model.get("machine", []):
        path = DOCS / machine["doc"]
        if MACHINE_BEGIN not in path.read_text():
            found.append(
                f"machine `{machine['id']}`: `{machine['doc']}` has no place marked for it"
            )
            continue
        pages[path] = lambda text, machine=machine: charted(text, machine)
    for path, draw in pages.items():
        text = path.read_text()
        if command == "write":
            path.write_text(draw(text))
        elif draw(text) != text:
            found.append(f"`{path.relative_to(DOCS)}` is stale: run `just model-views`")
    for line in found:
        sys.stderr.write(f"model views: {line}\n")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "check"))

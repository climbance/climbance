"""Challenges read from their folders and stored:
`docs/architecture/content-repo/challenges.md`."""

import ast
import json
import tomllib
from pathlib import Path
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    StringConstraints,
    TypeAdapter,
    ValidationError,
)

from climb.lab.challenges import ScenarioStore
from climb.lab.entry import public_function
from climb.lab.running import fits
from climb.lab.scenario import Scenario, ScenarioType
from climb.lab.system import Connection, Name, System, accepted
from climb.schema.lab import OPEN_LAB_ID, LabChallenge
from climb.storage import Database

FILE = "challenge.toml"
SLUG = TypeAdapter(Annotated[str, Field(max_length=64, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")])

# no null character, which a text column refuses
type Prose = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\x00]+$")
]


class ChallengeFile(BaseModel):
    """`inputs` holds the sample of each input, or `{ file = "…" }`."""

    model_config = ConfigDict(extra="forbid")

    title: Prose
    description: Prose
    goal: Prose
    draft: bool = False
    inputs: dict[Name, JsonValue]
    connections: list[Connection]
    output: Name


class RefusedChallenge(BaseModel):
    challenge: str
    reason: str


class ChallengeSeedResult(BaseModel):
    ingested: list[str] = []
    updated: list[str] = []
    unchanged: list[str] = []
    retired: list[str] = []
    refused: list[RefusedChallenge] = []


class NoChallenges(ValueError):
    """The folder holds none, so it is likely the wrong one."""


async def seed_challenges(source: Path, *, root: Database) -> ChallengeSeedResult:
    """A refused challenge stays as stored, and one whose folder is gone is
    retired."""
    folders = {each.name: each for each in sorted(source.iterdir()) if each.is_dir()}
    if not any((folder / FILE).is_file() for folder in folders.values()):
        raise NoChallenges(f"{source} holds no folder with a {FILE}")

    store = ScenarioStore(root)
    stored = store.challenges()
    result = ChallengeSeedResult()
    changed: list[LabChallenge] = []
    for slug, folder in folders.items():
        try:
            read = await read_challenge(folder)
        # a wrong value, system, function, TOML or JSON
        except (ValueError, OSError) as wrong:
            result.refused.append(RefusedChallenge(challenge=slug, reason=_reason(wrong)))
            continue
        before = stored.get(slug)
        # as JSON: equality takes 1 for true, and ignores the order of fields
        if before is not None and before.model_dump_json() == read.model_dump_json():
            result.unchanged.append(slug)
            continue
        (result.updated if before else result.ingested).append(slug)
        changed.append(read)
    result.retired = [
        slug for slug, each in stored.items() if slug not in folders and not each.retired
    ]
    store.write(changed, result.retired)
    return result


async def read_challenge(folder: Path) -> LabChallenge:
    slug = SLUG.validate_python(folder.name)
    if slug == OPEN_LAB_ID:
        raise ValueError(f"{slug} is the engine's own scenario")
    files = {each.name: each for each in folder.iterdir() if each.name[0] not in "._"}
    if FILE not in files:
        raise ValueError(f"no {FILE}")
    authored = ChallengeFile.model_validate(tomllib.loads(files.pop(FILE).read_text()))
    codes = {
        name.removesuffix(".py"): files.pop(name).read_text()
        for name in sorted(files)
        if name.endswith(".py")
    }
    inputs = {name: _sample(name, value, files) for name, value in authored.inputs.items()}
    if unused := sorted(files.keys() - set(_named(authored.inputs))):
        raise ValueError(f"no input reads {', '.join(unused)}")
    fits(inputs)

    system = System(
        inputs=list(inputs), workers=codes, connections=authored.connections, output=authored.output
    )
    await accepted(system)
    for name, code in codes.items():
        if (function := public_function(ast.parse(code))) != name:
            raise ValueError(f"{name}.py holds def {function}, and needs def {name}")
    scenario = Scenario(
        id=slug,
        type=ScenarioType.CHALLENGE,
        title=authored.title,
        description=authored.description,
        goal=authored.goal,
        system=system,
        inputs=inputs,
    )
    held = scenario.model_dump(exclude={"type": True, "system": {"names"}})
    return LabChallenge(**held, draft=authored.draft, retired=False)


def _named(inputs: dict[str, JsonValue]) -> dict[str, str]:
    """The input each file is read for, by the file's name."""
    return {
        value["file"]: name
        for name, value in inputs.items()
        if isinstance(value, dict) and value.keys() == {"file"} and isinstance(value["file"], str)
    }


def _sample(name: str, value: JsonValue, files: dict[str, Path]) -> JsonValue:
    if (file := next(iter(_named({name: value})), None)) is not None:
        # looked up by name, so a path out of the folder is not one
        if file not in files:
            raise ValueError(f"the input {name} reads {file}, which is not in the folder")
        value = _content(files[file])
    if isinstance(value, str) and "\x00" in value:
        raise ValueError(f"the input {name} holds a null character")
    return value


def _content(path: Path) -> JsonValue:
    if path.suffix == ".json":
        return json.loads(path.read_text())
    if path.suffix in {".md", ".txt"}:
        return path.read_text().removesuffix("\n")
    raise ValueError(f"{path.name} is not a .md, .txt or .json file")


def _reason(wrong: Exception) -> str:
    if isinstance(wrong, ValidationError):
        # one line, where pydantic writes a block
        return "; ".join(
            f"{'.'.join(map(str, each['loc']))}: {each['msg']}".removeprefix(": ")
            for each in wrong.errors()
        )
    return str(wrong)

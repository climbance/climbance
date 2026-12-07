"""Sync lines, the shape a client writes and reads, mapped to this project's
records and back. Content is named by slug on the wire and by id in
the store."""

from typing import Any

# the wire's queue modes against the store's: `api/knowledge-sync.md`
WIRE_MODES = {"drill": "filtered"}
STORE_MODES = {ours: theirs for theirs, ours in WIRE_MODES.items()}
EXAM = "exam-L"


class Unknown(Exception):
    """A record naming content the store does not hold. The client drops it."""


def mode_in(mode: str) -> tuple[str, int | None]:
    """The stint's mode, and an exam's level."""
    if mode.startswith(EXAM):
        return "exam", int(mode.removeprefix(EXAM))
    return WIRE_MODES.get(mode, mode), None


def mode_out(mode: str, level: int | None) -> str:
    return f"{EXAM}{level}" if mode == "exam" else STORE_MODES.get(mode, mode)


def answer_out(row: dict[str, Any]) -> dict[str, Any]:
    """An attempt line, leaving out each optional field that is empty."""
    line: dict[str, Any] = {"course": row["module"], "id": row["question"], "ok": row["correct"]}
    if row["guess"]:
        line["guess"] = True
    if row["grade"] is not None:
        line["grade"] = row["grade"]
    for ticks in ("missed", "traps"):
        if row[ticks]:
            line[ticks] = row[ticks]
    if row["wrong"]:
        line["wrong"] = True
    if row.get("measure") is not None:
        line["measure"] = row["measure"]
    for key in ("estimate", "called_clean", "tapped", "located"):
        if row.get(key) is not None:
            line[key] = row[key]
    return line

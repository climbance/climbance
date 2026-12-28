"""Copies of a lab's workers: `docs/architecture/api/lab-placing.md`, A copied
function."""

import re
from itertools import count
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, insert, select

from climb.lab.connecting import ConnectionChanges, rewired, store_lines
from climb.lab.current import NAME_CHARS, LabStore, Moved, add_worker, locked
from climb.lab.placing import NewId, WorkersFull
from climb.lab.system import WORKERS, Name
from climb.lab.table import lab_parts, labs
from climb.schema.lab import CopiedFrom, Lab, PartKind, Place


class OriginalGone(Moved):
    def __init__(self) -> None:
        super().__init__("A function to copy was removed on another device.")


class Copy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: NewId
    # the worker it is made from
    of: Name
    place: Place


class CopiedWorkers(BaseModel):
    """Made together or not at all. `changes` are made once the copies are
    there, as to insert one into a connection."""

    model_config = ConfigDict(extra="forbid")

    copies: Annotated[list[Copy], Field(min_length=1, max_length=WORKERS)]
    changes: ConnectionChanges = ConnectionChanges()

    @model_validator(mode="after")
    def _each_once(self) -> Self:
        for named in ({each.id for each in self.copies}, {each.of for each in self.copies}):
            if len(named) < len(self.copies):
                raise ValueError("a function is copied twice")
        return self


def copied(store: LabStore, user_id: str, lab_id: str, asked: CopiedWorkers) -> Lab:
    """The lab with the copies and the connections between them."""
    with store.root.begin() as conn:
        locked(conn, user_id, lab_id)
        lab = store.read(conn, labs.c.id == lab_id)[0]
        of = lab_parts.c
        # stored together, so one of them there means a repeated save
        there = (of.lab_id == lab_id) & of.id.in_([each.id for each in asked.copies])
        if conn.execute(select(of.id).where(there)).first() is not None:
            return lab
        wanted = {each.of: each for each in asked.copies}
        originals = [each for each in lab.workers if each.id in wanted]
        if len(originals) < len(wanted):
            raise OriginalGone
        if len(lab.workers) + len(wanted) > WORKERS:
            raise WorkersFull
        names = {each.name for each in (*lab.inputs, *lab.workers)}
        last = conn.execute(select(func.max(of.position)).where(of.lab_id == lab_id)).scalar_one()
        # in the lab's order, so the names follow it too
        for position, original in enumerate(originals, last + 1):
            new = wanted[original.id]
            name = _next(original.name, names)
            names.add(name)
            conn.execute(
                insert(lab_parts).values(
                    lab_id=lab_id, id=new.id, kind=PartKind.WORKER, name=name,
                    position=position, x=new.place.x, y=new.place.y,
                )
            )  # fmt: skip
            made_from = CopiedFrom(worker=original.id, revision=original.worker_revision)
            add_worker(
                conn, lab_id, new.id, original.code, original.inputs,
                draft=original.draft, copied=made_from,
            )  # fmt: skip
        between = {
            (wanted[each.worker].id, each.input): wanted[each.source].id
            for each in lab.connections
            if each.worker in wanted and each.source in wanted
        }
        store_lines(conn, lab_id, {}, between)
        return rewired(store, conn, lab_id, asked.changes)


def _next(name: str, taken: set[str]) -> str:
    """The first free name after this one: `splitter_2` after `splitter`."""
    numbered = re.fullmatch(r"(.+)_([0-9]{1,9})", name)
    base, after = (numbered[1], int(numbered[2])) if numbered else (name, 1)
    names = (f"{base[: NAME_CHARS - len(f'_{at}')]}_{at}" for at in count(after + 1))
    return next(each for each in names if each not in taken)

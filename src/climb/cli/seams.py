import argparse
import sys
from datetime import UTC, datetime

from sqlalchemy import text

from climb.cli.seam_rules import SEAMS, Found
from climb.storage import Database

SHOWN = 5


def broken_seams(root: Database, now: datetime | None = None) -> dict[str, Found]:
    """Each rule's breaking rows, read in one snapshot that refuses a write."""
    at = now or datetime.now(UTC)
    with root.transaction(), root.begin() as conn:
        conn.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        return {one.id: one.rows(root, at) for one in SEAMS}


def seams(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    """Every seam rule with its count of breaking rows and the first few."""
    if args.show < 0:
        parser.error("--show must be zero or greater")
    found = broken_seams(root)
    for rule, rows in found.items():
        print(f"{rule:<28} {len(rows)}")
        for row in rows[: args.show]:
            print("    " + "  ".join(str(value) for value in row))
        if len(rows) > args.show:
            print(f"    and {len(rows) - args.show} more")
    broken = [rule for rule, rows in found.items() if rows]
    if broken:
        sys.stdout.flush()
        parser.exit(1, f"seams: {len(broken)} of {len(found)} rules broken\n")
    print(f"seams: all {len(found)} rules hold")

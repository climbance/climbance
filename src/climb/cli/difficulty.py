"""The judge's correction and the judge's ratings.

`cli/difficulty/judge.md` gives the design. The anchors and their draws are
read from files outside every repository, and never stored.
"""

import argparse
import csv
import hashlib
import sys
import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from climb.calls import CallLog, Transport
from climb.cli.transport import transport
from climb.difficulty import Anchor, correct, draw, rating, standing_correction
from climb.difficulty.judge import current
from climb.generation import Corpus
from climb.ratings import CorrectionLog, DrawLog, RatingLog
from climb.schema import DifficultyDraw, Problem, band
from climb.storage import Database

HASH_LENGTH = 12


def difficulty(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    if args.action == "correct":
        return corrected(args, parser, root)
    return judged(args, parser, root)


def corrected(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    """The anchors' draws fitted to a correction, stored under `--write`."""
    anchors = read_anchors(args.anchors, parser)
    try:
        draws = [
            DifficultyDraw.model_validate_json(line)
            for line in args.anchor_draws.read_text().splitlines()
            if line.strip()
        ]
    except (OSError, ValueError) as exc:
        parser.exit(2, f"difficulty: {args.anchor_draws} holds no draws: {exc}\n")
    anchor_set = hashlib.sha256(args.anchors.read_bytes()).hexdigest()[:HASH_LENGTH]
    try:
        correction = correct(draws, anchors, anchor_set=anchor_set)
    except ValueError as exc:
        parser.exit(2, f"difficulty: {exc}\n")
    print(
        f"anchor set {anchor_set}: {correction.anchors_fitted} fitted,"
        f" {correction.anchors_held_out} held out, of {len(anchors)};"
        f" {correction.draws} draws a statement"
    )
    print(f"line: score = {correction.intercept:.1f} + {correction.slope:.3f} x judged")
    print(
        f"held out: Spearman {correction.held_out_spearman:.3f},"
        f" mean error {correction.held_out_mean_error:.0f}, deviation {correction.deviation:.0f}"
    )
    if not args.write:
        print("difficulty: nothing stored; --write stores the correction")
        return
    CorrectionLog(root).append(correction)
    print(f"difficulty: correction {correction.id} stored")


def judged(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    """Every served problem with no rating under the standing correction, drawn
    and rated; the draws and ratings stored only under `--write`."""
    correction = standing_correction(CorrectionLog(root).all())
    if correction is None:
        parser.exit(
            2, "difficulty: no correction matches the judge; run `difficulty correct --write`\n"
        )
    corpus = Corpus.at(root)
    ratings, draw_log = RatingLog(root), DrawLog(root)
    rated = {one.problem_id for one in ratings.all() if one.correction_id == correction.id}
    todo = [one for one in corpus.problems.all() if one.served and one.id not in rated]
    todo = todo[: args.limit]
    stored: dict[str, list[DifficultyDraw]] = {}
    for held_draw in draw_log.all():
        stored.setdefault(held_draw.problem_id, []).append(held_draw)
    print(f"difficulty: {len(todo)} problem(s) to rate under correction {correction.id[:8]}")
    held_by_problem = {
        problem.id: [d for d in stored.get(problem.id, []) if current(d, problem.statement)]
        for problem in todo
    }
    needs_calls = args.budget > 0 and any(
        len(held) < correction.draws for held in held_by_problem.values()
    )
    sender = transport(args, parser) if needs_calls else None
    calls = CallLog(root)
    spend, lock, counts = Spend(args.budget), threading.Lock(), Counter[str]()

    def one(problem: Problem) -> None:
        held = held_by_problem[problem.id]
        new = fresh(problem, correction.draws - len(held), sender, calls, spend) if sender else []
        if args.write:
            for made in new:
                draw_log.append(made)
        read = (held + new)[: correction.draws]
        if len(read) < correction.draws:
            with lock:
                counts["unrated"] += 1
            return
        rated_one = rating(problem.id, read, correction)
        if args.write:
            ratings.append(rated_one)
        with lock:
            counts["rated"] += 1
            print(
                f"{problem.id[:8]} {problem.difficulty!s:<6} -> {band(rated_one.score)!s:<6}"
                f" {rated_one.score:.0f} from {[d.judged for d in read]} ${spend.spent:.4f}",
                flush=True,
            )

    with ThreadPoolExecutor(args.workers) as pool:
        list(pool.map(one, todo))
    print(
        f"difficulty: {counts['rated']} rated, {counts['unrated']} left unrated with fewer than"
        f" {correction.draws} readable draws; spent ${spend.spent:.4f}"
    )
    if not args.write:
        print("difficulty: preview logs model calls. Use --write to keep new draws and ratings.")


class Spend:
    """Dollars spent across the run's threads, against its budget."""

    def __init__(self, budget: float) -> None:
        self.budget, self.spent, self.lock = budget, 0.0, threading.Lock()

    def open(self) -> bool:
        with self.lock:
            return self.spent < self.budget

    def add(self, cost: float | None) -> None:
        with self.lock:
            self.spent += cost or 0


def fresh(
    problem: Problem, wanted: int, sender: Transport, calls: CallLog, spend: Spend
) -> list[DifficultyDraw]:
    """Up to `wanted` new draws; an unreadable reply is a draw short."""
    got: list[DifficultyDraw] = []
    for _ in range(wanted):
        if not spend.open():
            break
        try:
            call, made = draw(problem.id, problem.statement, transport=sender, calls=calls)
        except Exception as exc:  # the call is logged; the problem is drawn on the next run
            sys.stderr.write(f"{problem.id[:8]}: {exc}\n")
            break
        spend.add(call.cost)
        if made is not None:
            got.append(made)
    return got


def read_anchors(path: Path, parser: argparse.ArgumentParser) -> dict[str, Anchor]:
    """`id`, `rating` and `split` (`fit` or `held_out`), one anchor a row."""
    try:
        with path.open() as listed:
            rows = list(csv.DictReader(listed))
        return {
            row["id"]: Anchor(rating=float(row["rating"]), held_out=row["split"] == "held_out")
            for row in rows
        }
    except (OSError, KeyError, ValueError) as exc:
        parser.exit(2, f"difficulty: {path} is no anchor list: {exc}\n")

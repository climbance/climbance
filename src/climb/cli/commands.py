"""Each command's name, and the function it runs."""

import argparse
from collections.abc import Callable

from climb.cli.ai_task import ai_task
from climb.cli.board import board
from climb.cli.card import card
from climb.cli.chance_loss import chance_loss_printed
from climb.cli.claim import claim
from climb.cli.claim_solutions import claim_solutions
from climb.cli.classify import classify
from climb.cli.copy_corpus import copy_corpus
from climb.cli.diagnose import diagnose
from climb.cli.difficulty import difficulty
from climb.cli.fill import fill
from climb.cli.generate import generate
from climb.cli.hand_match import hand_match
from climb.cli.invite import invitation
from climb.cli.judge import judge
from climb.cli.library import library
from climb.cli.match import match
from climb.cli.module import module, retired
from climb.cli.movement import moved
from climb.cli.problem import problem
from climb.cli.retime import retime
from climb.cli.score import score
from climb.cli.seams import seams
from climb.cli.seed import seed
from climb.cli.spot import spot
from climb.cli.user_log import user_log
from climb.storage import Database

# every command takes the parser, whether or not it exits through it
COMMANDS: dict[str, Callable[[argparse.Namespace, argparse.ArgumentParser, Database], None]] = {
    "seed": seed,
    "board": lambda args, _parser, root: board(args, root),
    # one command per record; the subject names the code, `--by-hand` the writer
    "claim": lambda args, parser, root: (
        claim_solutions if args.subject == "solutions" else claim if args.by_hand else classify
    )(args, parser, root),
    "problem": problem,
    "difficulty": difficulty,
    "ai-task": ai_task,
    "retime": lambda _args, _parser, root: retime(root),
    "generate": generate,
    "match": lambda args, parser, root: (hand_match if args.by_hand else match)(args, parser, root),
    "score": score,
    "movement": moved,
    "log": user_log,
    "card": lambda args, parser, _root: card(args, parser),
    "judge": lambda args, _parser, root: judge(args, root),
    "fill": lambda args, _parser, root: fill(args, root),
    "module": lambda args, parser, root: (
        retired(args, root) if args.action == "retire" else module(args, parser, root)
    ),
    "library": lambda args, parser, _root: library(args, parser),
    "invite": invitation,
    "copy-corpus": copy_corpus,
    "chance-loss": lambda _args, _parser, root: chance_loss_printed(root),
    "diagnose": diagnose,
    "spot": lambda args, parser, _root: spot(args, parser),
    "seams": seams,
}


def dispatch(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    COMMANDS[args.command](args, parser, root)

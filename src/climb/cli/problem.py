"""The by-hand writes on one stored problem: retiring it and rating it.

The author problems page reads the corpus, so this command only writes.
"""

import argparse

from climb import mint
from climb.cards import CardStore
from climb.cli.display import (
    case_line,
    configured,
    listing_code,
    one_of,
    sites,
)
from climb.generation import Corpus
from climb.log import RetirementRequestLog
from climb.outcomes import OutcomeLog
from climb.problems import KeepLog
from climb.ratings import RatingLog, standing_ratings, with_standing_difficulty
from climb.retirement import waits
from climb.schema import (
    Problem,
    RetirementRequest,
    Solution,
    TemplateMatch,
    TestCase,
)
from climb.solution_claims import SolutionClaimLog, derive
from climb.storage import Database
from climb.writing_history import problem_history


def problem(args: argparse.Namespace, parser: argparse.ArgumentParser, root: Database) -> None:
    if args.retire is None and args.keep is None and args.rate is None:
        parser.exit(2, "problem: --retire, --keep or --rate; /author/problems reads the corpus\n")
    corpus = Corpus.at(root)
    stored = corpus.problems.all()
    if not stored:
        parser.exit(0, "problem: no problem is stored\n")
    if args.retire is not None:
        return retired_by_hand(args, parser, stored, corpus, root)
    if args.keep is not None:
        return kept_by_hand(args, parser, stored, root)
    return rated_by_hand(args, parser, stored, root)


def retired_by_hand(
    args: argparse.Namespace,
    parser: argparse.ArgumentParser,
    stored: list[Problem],
    corpus: Corpus,
    root: Database,
) -> None:
    """The problem read whole, then retired under `--reason` once the reader
    says so. Every user is served it, so the loop never retires one."""
    if args.id:
        parser.exit(2, "problem: --retire names the problem it retires\n")
    one = one_of(stored, args.retire, parser, "problem")
    if not one.served:
        parser.exit(0, f"problem {one.id}: already {standing(one)}\n")
    print(page(one, corpus, root))
    for request in RetirementRequestLog(root).for_problem(one.id):
        print(request_line(request))
    try:
        answer = input(f"retire {one.id} as {args.reason}? [y/N]: ").strip().lower()
    except EOFError:
        answer = ""
    if answer != "y":
        parser.exit(0, "problem: nothing retired\n")
    left = corpus.problems.retire(one.id, args.reason)
    print(f"problem {left.id}: {standing(left)}")


def kept_by_hand(
    args: argparse.Namespace,
    parser: argparse.ArgumentParser,
    stored: list[Problem],
    root: Database,
) -> None:
    """A keep, appended without a prompt: it changes nothing a user is served,
    and answers each request named so far. A later request waits again."""
    if args.id:
        parser.exit(2, "problem: --keep names the problem it keeps\n")
    if not (args.note or "").strip():
        parser.exit(2, "problem: --keep needs --note, saying why the problem stays\n")
    one = one_of(stored, args.keep, parser, "problem")
    if not one.served:
        parser.exit(0, f"problem {one.id}: already {standing(one)}\n")
    keeps = KeepLog(root)
    before = keeps.all()
    waiting = [
        request
        for request in RetirementRequestLog(root).for_problem(one.id)
        if waits(request, one, before)
    ]
    keeps.append(mint.keep(one.id, args.note))
    for request in waiting:
        print(request_line(request))
    print(f"problem {one.id}: kept; {len(waiting)} request(s) answered")


def rated_by_hand(
    args: argparse.Namespace,
    parser: argparse.ArgumentParser,
    stored: list[Problem],
    root: Database,
) -> None:
    """A `user` rating, which stands over every machine one. Appended without
    a prompt: a later rating supersedes it, and both stay readable."""
    if not args.id:
        parser.exit(2, "problem: --rate names the score; the id names the problem\n")
    one = one_of(stored, args.id, parser, "problem")
    ratings = RatingLog(root)
    (before,) = with_standing_difficulty([one], ratings.for_problem(one.id))
    rating = mint.user_rating(one.id, args.rate)
    ratings.append(rating)
    print(f"problem {one.id}: {before.difficulty} -> {rating.label} ({rating.score:g})")


def labelled(one: Problem, root: Database) -> str:
    """The standing label and score, and the generator's label beside them."""
    stands = standing_ratings(RatingLog(root).for_problem(one.id)).get(one.id)
    if stands is None:
        return str(one.difficulty)
    return f"{stands.label} ({stands.score:g}, generator: {one.difficulty})"


def request_line(request: RetirementRequest) -> str:
    when = request.created_at.date().isoformat()
    return f"{when}  {request.user_id}  {request.reason}: {request.note}"


def aimed_at(one: Problem, forms: dict[str, str]) -> str:
    """The target, as a reader names it: the template's slug, or the
    technique."""
    if one.target_template_id is not None:
        return forms.get(one.target_template_id, one.target_template_id)
    return one.target_technique or "no target"


def standing(one: Problem) -> str:
    """Its status, and the reason where one retired it: readers treat the two
    retirements apart."""
    if one.retired_reason is not None:
        return f"{one.status}: {one.retired_reason}"
    return str(one.status)


def page(one: Problem, corpus: Corpus, root: Database) -> str:
    """One problem as a page: what it asks, the cases that decide it, every
    solution written for it, and what the run that wrote it left."""
    forms = slugs(root)
    solutions = corpus.solutions.for_problem(one.id)
    read = derive([one], solutions, SolutionClaimLog(root).claims())[one.id]
    matches = [match for match in corpus.matches.matches() if keyed(match, solutions)]
    return "\n".join(
        [
            f"# {one.title} ({one.id})",
            "",
            f"{aimed_at(one, forms)}, {labelled(one, root)}, {standing(one)}",
            f"techniques: {' '.join(read) or 'none read'}",
            f"written by {configured(one)}",
            "",
            "## statement",
            "",
            one.statement,
            "",
            *cases(corpus.cases.for_problem(one.id)),
            *code(solutions),
            *pairs(matches, forms),
            *sites(problem_history(OutcomeLog(root), one.id), none="none recorded"),
        ]
    )


def slugs(root: Database) -> dict[str, str]:
    """Every seeded template by id, since a problem and a match name one and a
    reader wants the form."""
    return {one.id: one.slug for card in CardStore(root).all() for one in card.templates}


def cases(stored: list[TestCase]) -> list[str]:
    """The set the problem carries, each naming whose answer it holds and the
    round that won it."""
    named = [f"  {case_line(one)}" for one in stored]
    return [f"## cases ({len(stored)})", *named, ""]


def code(solutions: list[Solution]) -> list[str]:
    """Every solution, headed by its role and the configuration that wrote it.
    Several canonicals is the ordinary case."""
    block: list[str] = []
    for one in solutions:
        block += [f"### {one.role} ({one.id})", "", f"{configured(one)}", ""]
        block += listing_code(one.role, one.code)[1:]
    return ["## solutions", "", *block] if block else ["## solutions", "", "none stored", ""]


def keyed(match: TemplateMatch, solutions: list[Solution]) -> bool:
    return any(match.solution_id == one.id for one in solutions)


def pairs(matches: list[TemplateMatch], forms: dict[str, str]) -> list[str]:
    """Which of a card's templates each solution displays. A form is displayed
    by code, so the pair names the solution rather than the problem."""
    if not matches:
        return ["## matches", "", "none stored", ""]
    named = [
        f"  {forms.get(one.template_id, one.template_id)[:24]:<24}  "
        f"{'displays' if one.matched else 'does not'}  {one.source}  {one.solution_id}"
        for one in matches
    ]
    return ["## matches", *named, ""]


__all__ = ["problem"]

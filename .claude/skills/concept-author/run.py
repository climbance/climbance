"""Write a module's subtopics in the background, one headless session a step.

    run.py --level 0 [--jobs 1] [--only SUB ...] [--setup-only]

Each subtopic is written in a git worktree of the content repository, on a
branch of its own cut from the run's branch. `stages.py` takes it through
the concept-author skill's stages, each step a `claude -p` session. A
subtopic whose check passes is committed and merged into the run's branch,
which the author reviews by digest and merges to main.
Touch `<runs>/STOP` to start no new subtopic. SKILL.md `## Running in the
background` gives the rest.
"""

import argparse
import concurrent.futures as cf
import json
import re
import shutil
import subprocess
import time
import tomllib
from pathlib import Path

import inputs
import stages

from climb.knowledge.authoring.status import markdown, topics

ENGINE = Path(__file__).resolve().parents[3]
CONTENT = ENGINE / "content"
# the subtopic py already wrote under another slug than python's
RENAMED = {"functions-scope": "functions"}
# the model of each role, `codex` or `codex:<model>` for Codex. A stage 3 fix
# rewrites whole questions, and Haiku's left the next diff review its own
# faults to find.
MODELS = {
    "writer": "opus",
    "reviewer": "opus",
    # a diff review checks one fix, and the decide step answers the digest
    "reviewer_diff": "opus",
    "decider": "opus",
    "fixer": "haiku",
    "fixer3": "sonnet",
    "solver": "opus",
    "form": "haiku",
    "digest": "sonnet",
}


def git(*args: str, cwd: Path = CONTENT, check: bool = True) -> str:
    done = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if check and done.returncode:
        raise RuntimeError(f"git {' '.join(args)}: {done.stderr.strip()}")
    return done.stdout.strip()


def stage(module: str, wt: Path) -> None:
    """Stages the module and the sources its concepts cite."""
    git("add", f"modules/{module}", *(["library"] if (wt / "library").exists() else []), cwd=wt)


def retire(wt: Path, branch: str, into: str) -> str:
    """Removes a subtopic's worktree and branch once `into` holds the branch."""
    held = subprocess.run(["git", "merge-base", "--is-ancestor", branch, into], cwd=CONTENT)
    if held.returncode:
        return f"kept {wt.name}: {branch} is not merged"
    if edited := git("diff", "--name-only", "HEAD", cwd=wt).split():
        return f"kept {wt.name}: uncommitted {', '.join(edited)}"
    # untracked files are a session's leftovers: the commit staged what counts
    git("worktree", "remove", "--force", str(wt))
    git("branch", "-D", branch)
    return f"removed {wt.name}"


def models(chosen: dict[str, str]) -> str:
    """Each role's CLI, its version and its model, for the commit body:
    `machine-records.md`."""
    return "Models: " + ", ".join(f"{role} {pin}" for role, pin in stages.pinned(chosen).items())


def plan(source: str) -> tuple[list[tuple[str, str, str]], dict[str, list[str]], dict[str, str]]:
    """Every subtopic of the source module, as (topic, slug, title), its needs,
    and each topic's title."""
    base = CONTENT / "modules" / source
    course = tomllib.loads((base / "course.toml").read_text())
    titles = {t["slug"]: (t.get("title", t["slug"]), t.get("tier", 1)) for t in course["topic"]}
    needs = tomllib.loads((base / "graph.toml").read_text()).get("needs", {})
    subs = [
        (t["slug"], RENAMED.get(s, s), t.get("sub_titles", {}).get(s, s))
        for t in course["topic"]
        for s in t["subs"]
    ]
    named = {RENAMED.get(k, k): [RENAMED.get(n, n) for n in v] for k, v in needs.items()}
    return subs, named, titles


def register(
    wt: Path, module: str, subs: list[tuple[str, str, str]], needs: dict, titles: dict
) -> None:
    """Name every subtopic in the module's course and graph before any job runs,
    so two jobs never edit the same line of either file."""
    base = wt / "modules" / module
    course = (base / "course.toml").read_text()
    have = tomllib.loads(course)
    known = {t["slug"]: t for t in have["topic"]}
    for topic in dict.fromkeys(t for t, _, _ in subs):
        mine = [(s, title) for t, s, title in subs if t == topic]
        if topic in known:
            new = [(s, title) for s, title in mine if s not in known[topic]["subs"]]
            if not new:
                continue
            old = "subs = [" + ", ".join(f'"{s}"' for s in known[topic]["subs"]) + "]"
            subs_line = (
                "subs = ["
                + ", ".join(f'"{s}"' for s in known[topic]["subs"] + [s for s, _ in new])
                + "]"
            )
            course = course.replace(old, subs_line, 1)
            head = "[topic.sub_titles]\n"
            at = course.index(head, course.index(f'slug = "{topic}"')) + len(head)
            course = course[:at] + "".join(f'"{s}" = "{t}"\n' for s, t in new) + course[at:]
        else:
            course += (
                f'\n[[topic]]\nslug = "{topic}"\ntier = {titles[topic][1]}\n'
                + f'title = "{titles[topic][0]}"\n'
                + "subs = ["
                + ", ".join(f'"{s}"' for s, _ in mine)
                + "]\n\n[topic.sub_titles]\n"
                + "".join(f'"{s}" = "{t}"\n' for s, t in mine)
            )
    (base / "course.toml").write_text(course)
    graph = (base / "graph.toml").read_text()
    present = tomllib.loads(graph).get("needs", {})
    lines = "".join(
        f'"{s}" = [' + ", ".join(f'"{n}"' for n in needs[s]) + "]\n"
        for _, s, _ in subs
        if s in needs and s not in present
    )
    at = graph.index("[needs]\n") + len("[needs]\n")
    (base / "graph.toml").write_text(graph[:at] + lines + graph[at:])


def write(args: argparse.Namespace, topic: str, sub: str, title: str) -> str:
    runs: Path = args.runs
    name = f"{sub}-L{args.level}"
    branch = f"{args.branch}-{name}"
    wt, scratch = runs / "wt" / name, runs / "scratch" / name
    if not wt.exists():
        git("worktree", "add", "-B", branch, str(wt), args.branch)
    if (scratch / "progress.md").exists() and not (scratch / "state.json").exists():
        # a session of the one-session runner left this: keep its concepts alone
        scratch.rename(scratch.with_name(f"{name}-old"))
    scratch.mkdir(parents=True, exist_ok=True)
    job = stages.Job(
        engine=ENGINE,
        module=args.module,
        topic=topic,
        sub=sub,
        title=title,
        level=args.level,
        wt=wt,
        scratch=scratch,
        log=runs / "logs" / f"{name}.log",
        models={k: getattr(args, k) for k in MODELS},
        hours=args.hours,
        shadow=args.shadow,
    )
    concepts = wt / "modules" / args.module / "concepts" / topic / f"{sub}.toml"
    # only the one-session runner wrote concepts with no state, and only at
    # level 0: above it the file comes from the lower levels, and may hold a
    # re-levelled concept
    if args.level == 0 and concepts.exists() and not job.state():
        job.mark("s1-write")
    try:
        if not stages.run(job, args.stop_after):
            return f"{sub}: STOPPED after stage {args.stop_after}"
    except stages.Failed as error:
        return f"{sub}: FAILED: {error}"
    digest = wt / "modules" / args.module / "review" / f"{topic}-{sub}-L{args.level}.md"
    first = digest.read_text().splitlines()[0] if digest.exists() else "FAILED: no digest"
    if not first.startswith("DONE"):
        return f"{sub}: {first}"
    stage(args.module, wt)
    # staged alone: a session can leave other files untracked
    if not git("diff", "--cached", "--name-only", cwd=wt):
        return f"{sub}: DONE"
    subject = (
        f"fix({args.module}): decide the questions of {topic}/{sub}"
        if args.decide
        else f"feat({args.module}): write {topic}/{sub} at level {args.level}"
    )
    git("commit", "-q", "-m", subject, "-m", models(job.models), cwd=wt)
    return f"{sub}: DONE"


def setup(args: argparse.Namespace) -> tuple[Path, list[tuple[str, str, str]], dict]:
    """The run's branch and worktree, every subtopic named in the module."""
    if not git("branch", "--list", args.branch):
        git("branch", args.branch, "main")
    main_wt = args.runs / "wt" / "integration"
    if not main_wt.exists():
        git("worktree", "add", str(main_wt), args.branch)
    # a branch behind main would cut each subtopic without main's fixes
    if git("status", "--porcelain", "--untracked-files=no", cwd=main_wt):
        raise SystemExit(f"setup: {main_wt} has uncommitted changes")
    merged = subprocess.run(
        ["git", "merge", "-q", "--no-edit", "main"], cwd=main_wt, capture_output=True, text=True
    )
    if merged.returncode:
        git("merge", "--abort", cwd=main_wt, check=False)
        raise SystemExit(
            f"setup: main does not merge into {args.branch}: {merged.stdout}{merged.stderr}"
        )
    subs, needs, titles = plan(args.source)
    register(main_wt, args.module, subs, needs, titles)
    # two jobs append lessons to graph.toml and skips to check.toml
    attributes = main_wt / ".gitattributes"
    for name in ("graph.toml", "check.toml"):
        rule = f"modules/{args.module}/{name} merge=union\n"
        if rule not in (attributes.read_text() if attributes.exists() else ""):
            with attributes.open("a") as f:
                f.write(rule)
    if git("status", "--porcelain", cwd=main_wt):
        git("add", ".gitattributes", f"modules/{args.module}", cwd=main_wt)
        git("commit", "-q", "-m", f"chore({args.module}): name the subtopics to write", cwd=main_wt)
    return main_wt, subs, needs


def schedule(args: argparse.Namespace, main_wt: Path, subs: list, needs: dict) -> None:
    """Start each subtopic once those it needs in its own topic are merged,
    `jobs` at once."""
    # the topic map gives each relation one owner, so a need in another topic
    # orders the learner's graph, not the writing
    topic = {s: t for t, s, _ in subs}
    needs = {s: [n for n in ns if topic.get(n) == topic.get(s)] for s, ns in needs.items()}
    report = args.runs / f"report-L{args.level}.md"
    review = main_wt / "modules" / args.module / "review"
    # a digest is `<topic>-<sub>-L<n>.md`, and a topic's slug may hold a hyphen
    digests = {p.stem for p in review.glob(f"*-L{args.level}.md")}
    done = {s for t, s, _ in subs if f"{t}-{s}-L{args.level}" in digests}
    # the pilot wrote these at levels 0 and 1 by hand
    finished = done | ({"control-flow", "functions"} if args.level <= 1 else set())
    known = {s for _, s, _ in subs}
    # --decide takes subtopics already written through the decide step, and
    # --only takes a pilot one for review, its write steps marked in state.json
    pilot = finished - done
    todo = [
        x
        for x in subs
        if (args.decide or x[1] not in finished or (args.only and x[1] in pilot))
        and (not args.only or x[1] in args.only)
    ]
    failed: set[str] = set()
    running: dict[cf.Future[str], str] = {}

    def log(line: str) -> None:
        with report.open("a") as f:
            f.write(f"- {time.strftime('%Y-%m-%d %H:%M')} {line}\n")
        print(line, flush=True)

    with cf.ThreadPoolExecutor(args.jobs) as pool:
        while todo or running:
            for x in [x for x in todo if failed & set(needs.get(x[1], []))]:
                todo.remove(x)
                failed.add(x[1])
                log(f"{x[1]}: SKIPPED, a subtopic it needs failed")
            ready = [x for x in todo if set(needs.get(x[1], [])) & known <= finished]
            while ready and len(running) < args.jobs and not (args.runs / "STOP").exists():
                x = ready.pop(0)
                todo.remove(x)
                running[pool.submit(write, args, *x)] = x[1]
            if not running:
                break
            for f in cf.wait(running, return_when=cf.FIRST_COMPLETED)[0]:
                sub = running.pop(f)
                try:
                    line = f.result()
                except Exception as error:  # a job's crash fails that subtopic alone
                    line = f"{sub}: FAILED: {error}"
                if line.endswith("DONE"):
                    branch = f"{args.branch}-{sub}-L{args.level}"
                    if errors := merge_checked(main_wt, branch, args.module):
                        line = f"{sub}: FAILED: merge: check: {errors[-1]}"
                    else:
                        log(retire(args.runs / "wt" / f"{sub}-L{args.level}", branch, args.branch))
                if line.endswith("DONE"):
                    finished.add(sub)
                else:
                    failed.add(sub)
                log(line)
    print(f"report: {report}")


def merge_checked(main_wt: Path, branch: str, module: str) -> list[str]:
    """Merges a subtopic's branch unless the merged module fails its check, and
    returns the check's errors. Subtopics written in parallel can each pass
    alone and clash together, as two concepts of one id did."""
    merged = subprocess.run(
        ["git", "merge", "-q", "--no-ff", "--no-commit", branch],
        cwd=main_wt,
        capture_output=True,
        text=True,
    )
    conflicts = git("diff", "--name-only", "--diff-filter=U", cwd=main_wt, check=False).split()
    if conflicts and all(c.startswith("library/") for c in conflicts):
        # one page fetched twice in a day: the snapshots differ by a stamp
        git("checkout", "--ours", "--", *conflicts, cwd=main_wt)
        git("add", "--", *conflicts, cwd=main_wt)
    elif merged.returncode:
        git("merge", "--abort", cwd=main_wt)
        return [f"merge conflicts in {', '.join(conflicts) or merged.stderr.strip()}"]
    done = subprocess.run(
        ["uv", "run", "climb", "module", "check", "--content", str(main_wt / "modules"), module],
        cwd=ENGINE,
        capture_output=True,
        text=True,
    )
    out = done.stdout + done.stderr
    if not re.search(r"^0 errors", out, re.M):
        git("merge", "--abort", cwd=main_wt)
        return [line for line in out.splitlines() if line.startswith("error")] or [out[-200:]]
    # a branch merged before leaves nothing to commit
    if git("diff", "--cached", "--name-only", cwd=main_wt):
        git("commit", "-q", "--no-edit", cwd=main_wt)
    return []


def cwd_of(pid: str) -> Path | None:
    # macOS keeps lsof in /usr/sbin, off a default PATH
    lsof = shutil.which("lsof") or "/usr/sbin/lsof"
    out = subprocess.run(
        [lsof, "-a", "-d", "cwd", "-Fn", "-p", pid], capture_output=True, text=True
    )
    paths = [line[1:] for line in out.stdout.splitlines() if line.startswith("n")]
    return Path(paths[0]) if paths else None


def status(args: argparse.Namespace) -> None:
    """One line per subtopic: its state, its last progress line, and its last
    activity, a silent one flagged."""
    subs, _, _ = plan(args.source)
    report = args.runs / f"report-L{args.level}.md"
    states = {}
    for line in report.read_text().splitlines() if report.exists() else []:
        sub, _, verdict = line.split(" ", 3)[-1].partition(": ")
        states[sub] = verdict.split(":")[0]
    sessions = subprocess.run(
        ["pgrep", "-f", "claude -p|codex exec"], capture_output=True, text=True
    )
    now = time.time()
    for topic, sub, _ in subs:
        name = f"{sub}-L{args.level}"
        scratch, log = args.runs / "scratch" / name, args.runs / "logs" / f"{name}.log"
        # a session runs in its subtopic's worktree; its prompt names others
        live = sessions.stdout and any(
            cwd_of(pid) == args.runs / "wt" / name for pid in sessions.stdout.split()
        )
        state = "running" if live else states.get(sub, "queued").lower()
        files = [p for p in [log, *scratch.rglob("*")] if p.is_file()]
        if not files and state == "queued":
            continue
        quiet = (now - max(p.stat().st_mtime for p in files)) / 60 if files else 0
        progress = scratch / "progress.md"
        last = progress.read_text().splitlines()[-1] if progress.exists() else "-"
        flag = "  SILENT" if state == "running" and quiet > 20 else ""
        print(f"{topic}/{sub:24} {state:8} {quiet:5.0f} min ago  {last}{flag}")


def written_concepts(base: Path) -> list[dict]:
    """Every written concept of the module, with its topic and subtopic."""
    found = []
    for path in sorted((base / "concepts").rglob("*.toml")):
        for c in tomllib.loads(path.read_text()).get("concept", []):
            found.append({"topic": path.parent.name, "subtopic": path.stem} | c)
    return found


def relevel(args: argparse.Namespace) -> None:
    """Re-level the written concepts, as concepts.md `### Re-levelling` gives:
    one session proposes moves, a fresh one verifies them, and each subtopic
    with agreed moves is changed on a branch of its own."""
    main_wt = args.runs / "wt" / "integration"
    base = main_wt / "modules" / args.module
    folder = args.runs / "relevel"
    folder.mkdir(exist_ok=True)
    table = "\n".join(
        f"| {c['topic']}/{c['subtopic']} | {c['id']} | {c['level']} | {c['claim']} |"
        for c in written_concepts(base)
    )
    rubric = inputs.section((ENGINE / inputs.CONCEPTS).read_text(), "## Levels")
    given = (
        f"\n\n# Given\n\n## {inputs.CONCEPTS} `## Levels`\n\n````\n{rubric}\n````\n\n"
        "## Every written concept\n\n| Subtopic | Concept | Level | Claim |\n|---|---|---|---|\n"
        f"{table}\n"
    )
    job = stages.Job(
        engine=ENGINE,
        module=args.module,
        topic="",
        sub="relevel",
        title="",
        level=args.level,
        wt=main_wt,
        scratch=folder,
        log=args.runs / "logs" / "relevel.log",
        models={k: getattr(args, k) for k in MODELS},
        hours=args.hours,
    )
    proposed, verified = folder / "proposed.json", folder / "verified.json"
    if not proposed.exists():
        job.session("relevel-assess", args.reviewer, "relevel assess", given=given, out=proposed)
    moves = json.loads(proposed.read_text())
    print(f"proposed: {len(moves)} moves")
    if moves and not verified.exists():
        shown = given + f"\n## {proposed}\n\n````\n{proposed.read_text()}\n````\n"
        job.session(
            "relevel-verify",
            args.reviewer,
            "relevel verify",
            given=shown,
            proposed=proposed,
            out=verified,
        )
    verdicts = {v["concept"]: v for v in json.loads(verified.read_text())} if moves else {}
    agreed = [m for m in moves if verdicts.get(m["concept"], {}).get("agree")]
    print(f"agreed: {len(agreed)} moves, dropped {len(moves) - len(agreed)}")
    for topic, sub in dict.fromkeys((m["topic"], m["subtopic"]) for m in agreed):
        mine = folder / f"{sub}.json"
        mine.write_text(json.dumps([m for m in agreed if m["subtopic"] == sub], indent=1))
        name, branch = f"{sub}-relevel", f"{args.branch}-relevel-{sub}"
        wt = args.runs / "wt" / name
        if not wt.exists():
            git("worktree", "add", "-B", branch, str(wt), args.branch)
        scratch = args.runs / "scratch" / name
        scratch.mkdir(parents=True, exist_ok=True)
        sub_job = stages.Job(
            engine=ENGINE,
            module=args.module,
            topic=topic,
            sub=sub,
            title=sub,
            level=args.level,
            wt=wt,
            scratch=scratch,
            log=args.runs / "logs" / f"{name}.log",
            models=job.models,
            hours=args.hours,
        )
        if not sub_job.state().get("relevel"):
            stages.relevel(sub_job, mine)
        stage(args.module, wt)
        if git("diff", "--cached", "--name-only", cwd=wt):
            subject = f"fix({args.module}): re-level {topic}/{sub}"
            git("commit", "-q", "-m", subject, "-m", models(job.models), cwd=wt)
        git("merge", "-q", "--no-ff", "--no-edit", branch, cwd=main_wt)
        print(f"{sub}: re-levelled; {retire(wt, branch, args.branch)}")


def release(args: argparse.Namespace) -> None:
    """Merge the run's branch into the content repository's main, seed it
    locally and in prod, and rewrite STATUS.md."""
    if git("rev-parse", "--abbrev-ref", "HEAD") != "main" or git("status", "--porcelain"):
        raise SystemExit(f"release: {CONTENT} is not a clean checkout of main")
    if git("log", "--oneline", f"main..{args.branch}"):
        git("merge", "-q", "--no-ff", "--no-edit", args.branch)
        print(f"merged {args.branch} into main")
    base = CONTENT / "modules" / args.module
    found = topics(base)
    page = base / "STATUS.md"
    page.write_text(markdown(args.module, found))
    if git("status", "--porcelain"):
        git("add", str(page.relative_to(CONTENT)))
        git("commit", "-q", "-m", f"chore({args.module}): refresh the status")
        print("STATUS.md refreshed")
    pushed = subprocess.run(
        ["git", "push", "-q", "origin", "main"], cwd=CONTENT, capture_output=True, text=True
    )
    print("main: pushed" if not pushed.returncode else f"main: not pushed: {pushed.stderr.strip()}")
    seed = ["seed", "knowledge", f"content/modules/{args.module}"]
    for where, argv in [
        ("local", ["just", "seed-module", args.module]),
        ("prod", ["just", "prod", *seed]),
    ]:
        done = subprocess.run(argv, cwd=ENGINE, capture_output=True, text=True)
        last = (done.stdout + done.stderr).strip().splitlines()[-1:] or [""]
        if done.returncode:
            # prod needs the deployment repo's tunnel, which nothing here opens
            print(f"{where}: not seeded: {last[0]}")
            if where == "local":
                return
        else:
            print(f"{where}: seeded")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--module", default="py")
    p.add_argument("--source", default="py")
    p.add_argument("--level", type=int, required=True)
    p.add_argument("--jobs", type=int, default=1)
    p.add_argument("--hours", type=float, default=1, help="the limit on one step")
    for role, model in MODELS.items():
        p.add_argument(f"--{role.replace('_', '-')}", dest=role, default=model)
    p.add_argument("--branch", default="py-auto")
    p.add_argument("--runs", type=Path, default=ENGINE.parent / "py-runs")
    p.add_argument("--only", nargs="*", default=[])
    p.add_argument("--setup-only", action="store_true")
    p.add_argument("--shadow", action="store_true", help="run each review again as shadow.py gives")
    p.add_argument("--stop-after", type=int, default=3, help="the last stage, for a trial")
    p.add_argument("--status", action="store_true")
    p.add_argument("--decide", action="store_true", help="decide the --only subtopics' questions")
    p.add_argument(
        "--release", action="store_true", help="merge the run's branch into main and seed it"
    )
    p.add_argument("--relevel", action="store_true", help="re-level the written concepts")
    p.add_argument("--codex", action="store_true", help="run every role on Codex")
    p.add_argument("--rounds", type=int, default=stages.MAX_ROUNDS, help="review rounds per stage")
    args = p.parse_args()
    # a failed stage resumes with one round more, to review its last fix
    stages.MAX_ROUNDS = args.rounds
    if args.codex:
        # a role's own flag still names its model
        for role, model in MODELS.items():
            if getattr(args, role) == model:
                setattr(args, role, "codex")
    args.runs = args.runs.resolve()  # git runs in the content repo, not the cwd
    (args.runs / "logs").mkdir(parents=True, exist_ok=True)
    if args.status:
        return status(args)
    if args.release:
        return release(args)
    if args.relevel:
        return relevel(args)
    if args.decide and not args.only:
        p.error("--decide needs --only")
    main_wt, subs, needs = setup(args)
    if not args.setup_only:
        schedule(args, main_wt, subs, needs)


if __name__ == "__main__":
    main()

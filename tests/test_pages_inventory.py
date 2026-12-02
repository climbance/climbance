import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ROOT / "docs" / "architecture" / "core-package" / "screens.md"
JOURNEYS = ROOT / "docs" / "architecture" / "journeys"
APP = ROOT / "web" / "src" / "App.tsx"
SCREENS = ROOT / "native" / "src" / "app"

# each web route, by its path in App.tsx, and the inventory row it serves
WEB = {
    "algorithms": "The board",
    "ai-engineering": "AI Engineering Overview",
    "ai-engineering/drills": "AI Engineering drills",
    "ai-engineering/drills/study": "A queue",
    "algorithms/problems": "The problem listing",
    "algorithms/cards": "The cards",
    "algorithms/drills/judge": "Judging a solution",
    "algorithms/drills/fill": "Filling a key line",
    "algorithms/cards/:slug": "A card's trigger, brief and templates",
    "algorithms/cards/:slug/recall": "A recall",
    "algorithms/cards/:slug/recall/:template": "A recall",
    "algorithms/techniques": "The technique listing",
    "algorithms/techniques/:technique": "A technique's problems and cards",
    "algorithms/problems/:problemId": "A picked problem's record and statement",
    "algorithms/cold/:sittingId": "A cold sitting, running and ended",
    "ai-engineering/tasks": "The AI tasks",
    "ai-engineering/tasks/:taskId": "An AI task's sitting",
    "knowledge": "The knowledge home",
    "knowledge/queue": "A queue",
    "knowledge/:module": "A module",
    "knowledge/lessons": "The lessons",
    "knowledge/lessons/:module/:lesson": "A lesson",
    "knowledge/:module/:sub": "A subtopic",
    "knowledge/certifications": "The certifications",
    "knowledge/exam": "A level exam's choices",
    "settings": "The settings",
    "LOGIN": "The login",
    "PRIVACY": "The privacy policy",
    "TERMS": "The terms of use",
    "DELETION": "The deletion page",
    "gallery": "The gallery",
    "author": "The author pages",
    "author/product": "The author pages",
    "author/generation": "The author pages",
    "author/spend": "The author pages",
    "author/questions": "The author pages",
    "author/lessons": "The author pages",
    "author/cards": "The author pages",
    "author/problems": "The author pages",
}
# routes that serve no row: the page answering a path nothing else does, and
# redirects
WEB_UNLISTED = {
    "",
    "*",
    "author/workflow",
    "start",
    "knowledge/modules/:module",
    "knowledge/modules/:module/:sub",
}

# each phone screen file, by its path under native/src/app, and its row
PHONE_CARD = "(tabs)/algorithms/cards/[slug].tsx"
PHONE = {
    "(tabs)/algorithms/index.tsx": "The board",
    "(tabs)/algorithms/problems.tsx": "The problem listing",
    "(tabs)/algorithms/cards.tsx": "The cards",
    "(tabs)/algorithms/techniques.tsx": "The technique listing",
    "(tabs)/ai-engineering/index.tsx": "AI Engineering Overview",
    "(tabs)/ai-engineering/tasks.tsx": "The AI tasks",
    "(tabs)/ai-engineering/drills.tsx": "AI Engineering drills",
    "(tabs)/knowledge/index.tsx": "The knowledge home",
    "(tabs)/algorithms/techniques/[technique].tsx": "A technique's problems and cards",
    "(tabs)/algorithms/problems/[problem].tsx": "A picked problem's record and statement",
    "(tabs)/algorithms/cold/[sitting].tsx": "A cold sitting, running and ended",
    PHONE_CARD: "A card's trigger, brief and templates",
    "(tabs)/knowledge/[module].tsx": "A module",
    "quiz.tsx": "A queue",
    "exam.tsx": "A level exam's choices",
    "lessons.tsx": "The lessons",
    "lesson.tsx": "A lesson",
    "subtopic.tsx": "A subtopic",
    "certs.tsx": "The certifications",
    "settings.tsx": "The settings",
    "devices.tsx": "The signed-in devices",
    "login.tsx": "The login",
    "privacy.tsx": "The privacy policy",
    "terms.tsx": "The terms of use",
    "(tabs)/algorithms/cards/[slug]/recall.tsx": "A recall",
    "(tabs)/algorithms/drills/judge.tsx": "Judging a solution",
    "(tabs)/algorithms/drills/fill.tsx": "Filling a key line",
}
# files that are no screen: the layouts, and the sign-in callback that only
# hands the token over
PHONE_UNLISTED = {
    "_layout.tsx",
    "(tabs)/_layout.tsx",
    "(tabs)/index.tsx",
    "(tabs)/algorithms/_layout.tsx",
    "(tabs)/knowledge/_layout.tsx",
    "(tabs)/ai-engineering/_layout.tsx",
    "module.tsx",
    "signed-in.tsx",
}
# rows the phone holds inside a screen the table above already names
PHONE_PARTS = {
    "The landing page": "(tabs)/ai-engineering/index.tsx",
    "The start sheet": "(tabs)/knowledge/[module].tsx",
    "A lesson a queue offers": "quiz.tsx",
    "A placement a queue offers": "quiz.tsx",
    "A baseline test a queue offers": "quiz.tsx",
    "A topic's placement": "quiz.tsx",
    "An exam and its results": "quiz.tsx",
    "A certification's conditions": "certs.tsx",
    "A card's ladder and probes": PHONE_CARD,
    "The press starting a card's run": PHONE_CARD,
    "The required cards a locked card waits on, on that press": PHONE_CARD,
    "A sitting": "(tabs)/algorithms/problems/[problem].tsx",
    # the root layout wraps every screen in the boundary drawing it
    "The error screen": "_layout.tsx",
}


def inventory() -> dict[str, dict[str, str]]:
    text = PAGES.read_text()
    table = text[text.index("## Screens") : text.index("## Acts")]
    rows = {}
    for line in table.splitlines():
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) != 4 or cells[0] in ("Screen", "---"):
            continue
        rows[cells[0]] = {"web": cells[1], "phone": cells[2], "status": cells[3]}
    return rows


def web_routes() -> set[str]:
    text = APP.read_text()
    found = {p.lstrip("/") for p in re.findall(r'<Route path="([^"]*)"', text)}
    found |= set(re.findall(r"<Route path=\{(\w+)\}", text))
    if "<Route index" in text:
        found.add("")
    return found


def phone_files() -> set[str]:
    return {str(path.relative_to(SCREENS)) for path in SCREENS.rglob("*.tsx")}


def test_every_web_route_is_in_the_table():
    """A route added to App.tsx fails here until the test names its row."""
    assert web_routes() - WEB_UNLISTED == set(WEB)


def test_journeys_use_current_practice_routes():
    retired = re.compile(
        r"(?:`|\]\()(/(?:ai-tasks|cards|cold|fill|judge|problems|techniques)"
        r"(?=[/?#`)\s]|$)[^`)\s]*)"
    )
    stale = [
        f"{path.relative_to(ROOT)}:{number}: {match[1]}"
        for path in sorted(JOURNEYS.rglob("*.md"))
        for number, line in enumerate(path.read_text().splitlines(), 1)
        for match in retired.finditer(line)
    ]
    assert stale == []


def test_every_phone_screen_is_in_the_table():
    """A new screen under native/src/app fails here until its row is named."""
    assert phone_files() - PHONE_UNLISTED == set(PHONE)


def test_every_row_the_tables_name_is_in_the_inventory():
    """A row renamed in screens.md fails here until the tables follow it."""
    rows = inventory()
    named = set(WEB.values()) | set(PHONE.values()) | set(PHONE_PARTS)
    assert named - set(rows) == set()


def test_a_row_the_web_serves_names_the_web():
    """A route serving a row the inventory says the web lacks is a stale row."""
    rows = inventory()
    assert [row for row in set(WEB.values()) if rows[row]["web"] == "none"] == []


def test_the_phone_column_reads_none_exactly_where_no_screen_holds_the_row():
    """A screen shipped with its row still `none`, or a row claiming a screen
    the phone lacks, makes the inventory say what the phone does not do."""
    rows = inventory()
    held = set(PHONE.values()) | set(PHONE_PARTS)
    assert {name for name, row in rows.items() if row["phone"] != "none"} == held


def test_a_row_the_phone_holds_is_not_web_alone():
    """`web for now` and `web only` name a row the phone lacks."""
    rows = inventory()
    held = set(PHONE.values()) | set(PHONE_PARTS)
    stale = [name for name in held if rows[name]["status"] in ("web for now", "web only")]
    assert stale == []

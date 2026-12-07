import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ROOT / "docs" / "architecture" / "core-package" / "screens.md"
JOURNEYS = ROOT / "docs" / "architecture" / "journeys"
APP = ROOT / "web" / "src" / "App.tsx"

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
    "algorithms/techniques/:technique": "A technique's problems and cards",
    "algorithms/problems/:problemId": "A picked problem's record and statement",
    "ai-engineering/tasks": "The AI tasks",
    "ai-engineering/tasks/:taskId": "An AI task's sitting",
    "knowledge": "The knowledge home",
    "knowledge/:module/study": "A queue",
    "knowledge/queue": "A queue",
    "knowledge/:module": "A module",
    "knowledge/:module/lessons/:lesson": "A lesson",
    "knowledge/:module/:sub": "A subtopic",
    "knowledge/:module/exam": "A level exam's choices",
    "settings": "The settings",
    "LOGIN": "The login",
    "PRIVACY": "The privacy policy",
    "TERMS": "The terms of use",
    "DELETION": "The deletion page",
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


def inventory() -> dict[str, dict[str, str]]:
    text = PAGES.read_text()
    table = text[text.index("## Screens") : text.index("## Acts")]
    rows = {}
    for line in table.splitlines():
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) != 2 or cells[0] in ("Screen", "---"):
            continue
        rows[cells[0]] = {"web": cells[1]}
    return rows


def web_routes() -> set[str]:
    text = APP.read_text()
    found = {p.lstrip("/") for p in re.findall(r'<Route path="([^"]*)"', text)}
    found |= set(re.findall(r"<Route path=\{(\w+)\}", text))
    if "<Route index" in text:
        found.add("")
    return found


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


def test_every_row_the_tables_name_is_in_the_inventory():
    """A row renamed in screens.md fails here until the tables follow it."""
    rows = inventory()
    assert set(WEB.values()) - set(rows) == set()

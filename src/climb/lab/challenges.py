"""The seeded challenges, beside the engine's own open lab:
`docs/architecture/content-repo/challenges.md`."""

from sqlalchemy import ColumnElement, select, update
from sqlalchemy.dialects.postgresql import insert

from climb.lab.open_lab import OPEN_LAB
from climb.lab.scenario import OfferedScenario, Scenario, ScenarioShown, ScenarioType
from climb.lab.scoring import Scoring
from climb.lab.table import lab_challenges
from climb.schema.lab import LabChallenge
from climb.storage import Database

SHOWN = (
    lab_challenges.c.id,
    lab_challenges.c.title,
    lab_challenges.c.description,
    lab_challenges.c.goal,
    lab_challenges.c.requirements,
    lab_challenges.c.scoring.is_not(None).label("has_cases"),
)

# a scenario never holds how its answers are judged
UNSHOWN = {"scoring", "draft", "position", "retired"}


class ScenarioStore:
    def __init__(self, root: Database) -> None:
        self.root = root

    def shown(self) -> dict[str, ScenarioShown]:
        """Every scenario a lab may have started from, a retired one too."""
        with self.root.connect() as conn:
            rows = conn.execute(select(*SHOWN)).mappings().all()
        held = [ScenarioShown(type=ScenarioType.CHALLENGE, **row) for row in rows]
        return {each.id: each for each in [OPEN_LAB.shown, *held]}

    def offered(self, *, drafts: bool) -> list[OfferedScenario]:
        """What a user can start: the challenges in their order, then the open
        lab."""
        query = select(*SHOWN, lab_challenges.c.draft).where(*_offered(drafts))
        # by id too: a refused challenge keeps the place another one now has
        ordered = query.order_by(lab_challenges.c.position, lab_challenges.c.id)
        with self.root.connect() as conn:
            rows = conn.execute(ordered).mappings().all()
        held = [OfferedScenario(type=ScenarioType.CHALLENGE, **row) for row in rows]
        return [*held, OfferedScenario(**OPEN_LAB.shown.model_dump(), draft=False)]

    def startable(self, scenario_id: str, *, drafts: bool) -> Scenario | None:
        if scenario_id == OPEN_LAB.id:
            return OPEN_LAB
        query = select(lab_challenges).where(lab_challenges.c.id == scenario_id, *_offered(drafts))
        with self.root.connect() as conn:
            row = conn.execute(query).mappings().first()
        if row is None:
            return None
        held = LabChallenge.model_validate(row).model_dump(exclude=UNSHOWN)
        return Scenario(type=ScenarioType.CHALLENGE, **held)

    def scored(self, scenario_id: str) -> tuple[list[str], Scoring] | None:
        """The requirements and the cases of a challenge, a retired one too."""
        of = lab_challenges.c
        query = select(of.requirements, of.scoring).where(of.id == scenario_id)
        with self.root.connect() as conn:
            row = conn.execute(query).first()
        if row is None or row.scoring is None:
            return None
        return row.requirements, Scoring.model_validate(row.scoring)

    def challenges(self) -> dict[str, LabChallenge]:
        with self.root.connect() as conn:
            rows = conn.execute(select(lab_challenges)).mappings()
            return {row["id"]: LabChallenge.model_validate(row) for row in rows}

    def write(self, challenges: list[LabChallenge], retired: list[str]) -> None:
        with self.root.begin() as conn:
            for each in challenges:
                row = each.model_dump()
                added = insert(lab_challenges).values(row)
                conn.execute(added.on_conflict_do_update(index_elements=["id"], set_=row))
            gone = lab_challenges.c.id.in_(retired)
            conn.execute(update(lab_challenges).where(gone).values(retired=True))


def _offered(drafts: bool) -> list[ColumnElement[bool]]:
    hidden = (
        [lab_challenges.c.retired] if drafts else [lab_challenges.c.retired, lab_challenges.c.draft]
    )
    return [each.is_(False) for each in hidden]

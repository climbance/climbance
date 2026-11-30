from climb.problems.table import problem_keeps
from climb.schema import ProblemKeep
from climb.storage import Database, Log


class KeepLog(Log[ProblemKeep]):
    def __init__(self, root: Database) -> None:
        super().__init__(root, problem_keeps, ProblemKeep)

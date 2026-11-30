from climb.log.ai_table import model_recordings
from climb.schema import ModelRecording
from climb.storage import Database, Log


class ModelRecordingLog(Log[ModelRecording]):
    def __init__(self, root: Database) -> None:
        super().__init__(root, model_recordings, ModelRecording)

    def for_attempt(self, ai_attempt_id: str) -> list[ModelRecording]:
        return self.where(model_recordings.c.ai_attempt_id == ai_attempt_id)

    def for_task(self, ai_task_id: str) -> list[ModelRecording]:
        return self.where(model_recordings.c.ai_task_id == ai_task_id)

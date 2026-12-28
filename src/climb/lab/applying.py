"""One worker's draft made the code requests run:
`docs/architecture/api/lab.md`, A draft and the applied code."""

from anyio.to_thread import run_sync

from climb.lab.current import LabStore, Moved
from climb.lab.system import inputs_of
from climb.schema.lab import EditedWorker


async def applied(
    labs: LabStore,
    user_id: str,
    lab_id: str,
    part_id: str,
    draft_version: int,
    worker_revision: int,
    *,
    broker: str | None = None,
) -> EditedWorker:
    worker = await run_sync(labs.worker, user_id, lab_id, part_id)
    if worker.draft_version != draft_version:
        raise Moved(part_id)
    # also an apply repeated after its answer was lost
    if worker.draft == worker.code:
        return worker
    if worker.worker_revision != worker_revision:
        raise Moved(part_id)
    inputs = await inputs_of(part_id, worker.name, worker.draft, broker=broker)
    # the code that loaded: the draft can have changed meanwhile
    await run_sync(labs.apply_code, user_id, lab_id, part_id, worker.draft, inputs, worker_revision)
    return await run_sync(labs.worker, user_id, lab_id, part_id)

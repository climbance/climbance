import hashlib
import json
from typing import Any

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field

from climb.api.context import Root, UserId
from climb.knowledge import Synced, snapshot, sync
from climb.storage import version_of

router = APIRouter(prefix="/knowledge")


@router.get("/snapshot")
def content(request: Request, root: Root, _user_id: UserId) -> Response:
    """Every live module, at snapshot format 6: `api/snapshot.md`. The
    app syncs often and the content moves only at a seed, so an unchanged
    snapshot answers 304, built again only once the corpus version moved."""
    with root.connect() as conn:
        version = version_of(conn)
    asked = request.headers.get("if-none-match")
    # the corpus version the snapshot was last built at, and its ETag
    built: tuple[int, str] | None = getattr(request.app.state, "snapshot_built", None)
    if built and asked and (version, asked) == built:
        return Response(status_code=304, headers={"etag": asked})
    body = json.dumps(snapshot(root), separators=(",", ":"), sort_keys=True)
    tag = f'"{hashlib.sha256(body.encode()).hexdigest()}"'
    request.app.state.snapshot_built = (version, tag)
    if asked == tag:
        return Response(status_code=304, headers={"etag": tag})
    return Response(body, media_type="application/json", headers={"etag": tag})


class Upload(BaseModel):
    device: str = Field(min_length=1)
    records: list[dict[str, Any]]
    # each table's last append order the client already holds
    since: dict[str, int] = {}


@router.post("/sync")
def synced(root: Root, user_id: UserId, upload: Upload) -> Synced:
    return sync(root, user_id, upload.device, upload.records, upload.since)

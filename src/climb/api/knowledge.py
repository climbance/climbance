import hashlib
import json
from typing import Any

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import text

from climb.api.context import Root, UserId
from climb.knowledge import Synced, snapshot, sync
from climb.storage import Database, version_of

router = APIRouter(prefix="/knowledge")


@router.get("/snapshot")
def content(request: Request, root: Root, _user_id: UserId) -> Response:
    """Released knowledge at snapshot format 6."""
    return snapshot_response(request, root, foundations=True)


def snapshot_response(request: Request, root: Database, *, foundations: bool) -> Response:
    cache = "foundations_snapshot_built" if foundations else "author_snapshot_built"
    asked = request.headers.get("if-none-match")
    built: tuple[int, str] | None = getattr(request.app.state, cache, None)
    if built and asked == built[1]:
        with root.connect() as conn:
            if version_of(conn) == built[0]:
                return Response(status_code=304, headers={"etag": built[1]})
    # Keep the version, questions, lessons and drawings at one publication.
    with root.transaction(), root.begin() as conn:
        conn.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        version = version_of(conn)
        content = snapshot(root, foundations=foundations)
    body = json.dumps(content, separators=(",", ":"), sort_keys=True)
    tag = f'"{hashlib.sha256(body.encode()).hexdigest()}"'
    setattr(request.app.state, cache, (version, tag))
    if asked == tag:
        return Response(status_code=304, headers={"etag": tag})
    return Response(body, media_type="application/json", headers={"etag": tag})


class Upload(BaseModel):
    # A keyed copy names its owner. Older clients omit this field.
    user_id: str | None = None
    device: str = Field(min_length=1)
    records: list[dict[str, Any]]
    # each table's last append order the client already holds
    since: dict[str, int] = {}


@router.post("/sync", responses={409: {"description": "The copy belongs to another account"}})
def synced(root: Root, user_id: UserId, upload: Upload) -> Synced:
    if upload.user_id is not None and upload.user_id != user_id:
        raise HTTPException(409, "The signed-in account has changed. Reload to open its copy.")
    return sync(root, user_id, upload.device, upload.records, upload.since)

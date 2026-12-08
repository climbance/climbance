"""Signing in with no provider, as the user `CLIMB_DEV_LOGIN` names, for
local work: `api/sign-in.md` gives the guards that keep it off a deployed
engine."""

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import RedirectResponse

from climb.api.context import Root, on_loopback
from climb.api.signin import session_redirect
from climb.log import named, opened

router = APIRouter(prefix="/auth", include_in_schema=False)


@router.get("/dev")
async def dev_login(request: Request, root: Root) -> RedirectResponse:
    if not on_loopback(request):
        raise HTTPException(403, "the dev login answers on 127.0.0.1 alone")
    user_id = request.app.state.dev_user
    await run_in_threadpool(named, root, user_id)
    token = await run_in_threadpool(opened, root, user_id)
    return session_redirect(token, secure=False)

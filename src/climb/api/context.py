from typing import Annotated

from fastapi import Depends, HTTPException, Request

from climb.log import app_user_of, user_of
from climb.storage import Database

# the cookie a signed-in browser carries its session's token in
SESSION_COOKIE = "session"
# the addresses only a request from this machine arrives at
LOOPBACK = {"127.0.0.1", "::1"}


def _root(request: Request) -> Database:
    return request.app.state.root


Root = Annotated[Database, Depends(_root)]


def bearer_of(request: Request) -> str | None:
    """The app's token where the request carries one."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token if scheme.lower() == "bearer" and token else None


def _user_id(request: Request, root: Root) -> str:
    # an app's bearer token or the pages' session, read on every request, so a
    # revoked one ends at once. Each reaches every route: `api/app-tokens.md`
    token = bearer_of(request)
    if token:
        user_id = app_user_of(root, token)
    else:
        cookie = request.cookies.get(SESSION_COOKIE)
        user_id = user_of(root, cookie) if cookie else None
    if user_id is None:
        raise HTTPException(401, "not signed in")
    return user_id


UserId = Annotated[str, Depends(_user_id)]


def on_loopback(request: Request) -> bool:
    # the address the request arrived at, which another machine's request never
    # is. Checked per request: the app is built before any address is bound
    server = request.scope.get("server")
    return server is not None and server[0] in LOOPBACK


def author(request: Request, user_id: str) -> bool:
    return user_id == request.app.state.hosted_author or (
        user_id == request.app.state.dev_user and on_loopback(request)
    )


def author_id(request: Request, user_id: UserId) -> str:
    if not author(request, user_id):
        raise HTTPException(403, "author access is required")
    return user_id

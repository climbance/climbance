from enum import StrEnum
from typing import Annotated

from fastapi import Depends, HTTPException, Request, params

from climb.log import LiveSession, session_of
from climb.storage import Database

# the cookie a signed-in browser carries its session's token in
SESSION_COOKIE = "session"
# the loopback listeners used by the dev login
LOOPBACK = {"127.0.0.1", "::1"}


def _root(request: Request) -> Database:
    return request.app.state.root


Root = Annotated[Database, Depends(_root)]


def _session(request: Request, root: Root) -> LiveSession:
    # the session is read on every request, so a revoked one ends at once
    cookie = request.cookies.get(SESSION_COOKIE)
    session = session_of(root, cookie) if cookie else None
    if session is None:
        raise HTTPException(401, "not signed in")
    return session


Session = Annotated[LiveSession, Depends(_session)]


def _user_id(session: Session) -> str:
    return session.user_id


UserId = Annotated[str, Depends(_user_id)]


def on_loopback(request: Request) -> bool:
    # The local end of the connection, including connections from a proxy.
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


class Feature(StrEnum):
    """A part of the engine off until a deployment names it: `api/sign-in.md`,
    Features a deployment switches on."""

    ASSISTANT = "assistant"
    LAB = "lab"


def features_named(value: str | None) -> frozenset[Feature]:
    # an unknown name raises, so a mistyped feature fails the start
    return frozenset(Feature(name.strip()) for name in (value or "").split(",") if name.strip())


def features_of(request: Request, user_id: str) -> frozenset[Feature]:
    # the author reaches every feature, on or off
    return frozenset(Feature) if author(request, user_id) else request.app.state.features


def allowed(request: Request, user_id: str, feature: Feature) -> None:
    """Answers 404 for a feature that is off, as for a route the API lacks."""
    if feature not in features_of(request, user_id):
        raise HTTPException(404, "Not Found")


def switched_on(feature: Feature) -> params.Depends:
    def checked(request: Request, user_id: UserId) -> None:
        allowed(request, user_id, feature)

    return Depends(checked)

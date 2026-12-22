"""The routes the pages sign in and out through: the sign-ins the engine
offers, who the session signs in as, and ending the session a browser
carries."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from climb.api.context import (
    SESSION_COOKIE,
    Feature,
    Root,
    Session,
    UserId,
    author,
    features_of,
    on_loopback,
)
from climb.log import (
    ConnectedAccount,
    Provider,
    UserLog,
    account_deleted,
    connected_accounts,
    email_of,
    revoked,
    session_of,
    whole_log,
)

router = APIRouter()


class Offered(BaseModel):
    """What the login page offers."""

    providers: list[Provider]
    # the user the dev login signs in as, where it is enabled
    dev_login: str | None


@router.get("/sign-in")
def offered(request: Request) -> Offered:
    dev_login = request.app.state.dev_user if on_loopback(request) else None
    return Offered(providers=request.app.state.providers, dev_login=dev_login)


class Me(BaseModel):
    """Who the session signs in as. The engine mints the id, and the address is
    the provider's, so a user reached by the dev login carries none."""

    user_id: str
    email: str | None
    author: bool  # whether the author pages answer the user
    features: list[Feature]  # those answering the user, in the order declared
    accounts: list[ConnectedAccount]  # oldest first, and none for the dev login


@router.get("/me")
def me(request: Request, response: Response, root: Root, session: Session) -> Me:
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Session-Expires"] = session.expires_at.isoformat()
    user_id = session.user_id
    return Me(
        user_id=user_id,
        email=email_of(root, user_id),
        author=author(request, user_id),
        features=[one for one in Feature if one in features_of(request, user_id)],
        accounts=connected_accounts(root, user_id),
    )


@router.delete(
    "/session", status_code=204, responses={409: {"description": "The session changed accounts"}}
)
def signed_out(request: Request, root: Root, user_id: str | None = None) -> Response:
    # revoked rather than only forgotten: a copy of the cookie signs nobody in
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        if user_id is not None:
            current = session_of(root, token)
            if current is not None and current.user_id != user_id:
                raise HTTPException(409, "The signed-in account has changed. Reload to continue.")
        revoked(root, token)
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="lax")
    return response


@router.get("/account/export")
def exported(response: Response, root: Root, user_id: UserId) -> UserLog:
    """The user's whole log, as `climb log export` prints it."""
    response.headers["content-disposition"] = 'attachment; filename="climbance-record.json"'
    return whole_log(root, user_id)


class Deleting(BaseModel):
    # the name the account menu shows, typed back: the deletion cannot be undone
    confirm: str


@router.delete("/account", status_code=204)
def deleted(deleting: Deleting, root: Root, user_id: UserId) -> Response:
    if deleting.confirm.strip() != (email_of(root, user_id) or user_id):
        raise HTTPException(422, "the confirmation does not name this account")
    account_deleted(root, user_id)
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="lax")
    return response

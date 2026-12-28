from collections.abc import Awaitable, Callable, Collection
from pathlib import Path

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from starlette.types import Lifespan

from climb.api.account import router as account
from climb.api.assistant import router as assistant
from climb.api.author import router as author
from climb.api.card_reads import router as card_reads
from climb.api.context import Feature
from climb.api.devlogin import router as dev_login_router
from climb.api.feedback import router as feedback
from climb.api.knowledge import router as knowledge
from climb.api.lab import router as lab
from climb.api.listing import router as listing
from climb.api.pages import Pages
from climb.api.picks import router as picks
from climb.api.practice import router as practice
from climb.api.prompts import router as prompts
from climb.api.reads import router as reads
from climb.api.signin import SignIn, install
from climb.api.submissions import router as submissions
from climb.api.writes import router as writes
from climb.calls import Reply, Transport
from climb.caps import TooOften
from climb.lab.checking import LabChecks
from climb.lab.running import LabRuns
from climb.log import Faulted
from climb.sitting import Missing, Refused
from climb.storage import Database

# the path whatever serves the pages routes to the API, on the pages' origin
PREFIX = "/api"
# the methods a write is sent with
WRITES = {"POST", "PUT", "PATCH", "DELETE"}


def create_app(
    root: Database,
    *,
    sign_in: SignIn | None = None,
    dev_login: str | None = None,
    hosted_author: str | None = None,
    pages: Path | None = None,
    ai_transport: Transport[Awaitable[Reply]] | None = None,
    features: Collection[Feature] = (),
    lifespan: Lifespan[FastAPI] | None = None,
) -> FastAPI:
    # a deployed engine signs its users in through a provider, so a client
    # beside the dev login is a deployment the flag would open
    if dev_login is not None and sign_in is not None:
        raise ValueError("the dev login refuses to start beside a provider's client")
    app = FastAPI(title="Climbance", lifespan=lifespan)
    app.state.root = root
    # what the login page offers, filled in below by what is configured
    app.state.providers = []
    app.state.dev_user = dev_login
    app.state.hosted_author = hosted_author
    # the features answering every user: `api/sign-in.md`
    app.state.features = frozenset(features)
    # none where no router key is set: an assisted sitting is refused
    app.state.ai_transport = ai_transport
    app.state.lab_runs = LabRuns(root)
    app.state.lab_checks = LabChecks(root, app.state.lab_runs)
    app.middleware("http")(_json_writes)
    app.add_exception_handler(Refused, _refused)
    app.add_exception_handler(TooOften, _refused)
    app.add_exception_handler(Faulted, _refused)
    app.include_router(reads, prefix=PREFIX)
    app.include_router(card_reads, prefix=PREFIX)
    app.include_router(listing, prefix=PREFIX)
    app.include_router(prompts, prefix=PREFIX)
    app.include_router(writes, prefix=PREFIX)
    app.include_router(submissions, prefix=PREFIX)
    app.include_router(practice, prefix=PREFIX)
    app.include_router(account, prefix=PREFIX)
    app.include_router(knowledge, prefix=PREFIX)
    app.include_router(picks, prefix=PREFIX)
    app.include_router(feedback, prefix=PREFIX)
    app.include_router(author, prefix=PREFIX)
    app.include_router(assistant, prefix=PREFIX)
    app.include_router(lab, prefix=PREFIX)
    if sign_in is not None:
        install(app, sign_in, PREFIX)
    if dev_login is not None:
        app.include_router(dev_login_router, prefix=PREFIX)
    # last, since a mount at the root answers every path the routes above left
    if pages is not None:
        app.mount("/", Pages(pages, PREFIX))
    return app


async def _json_writes(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    # a form on another site sends a form's content type, and JSON from another
    # origin needs a preflight this API never answers. So a write the session
    # cookie carries is refused unless it is JSON
    media_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if request.method in WRITES and media_type != "application/json":
        return JSONResponse({"detail": "a write is sent as JSON"}, status_code=415)
    return await call_next(request)


async def _refused(_: Request, error: Exception) -> JSONResponse:
    # only a refusal: a bare `ValueError` is also a defect the engine raised,
    # and stays a 500
    # 429 for the cap: the request is sound, and the same one stands a minute
    # later
    if isinstance(error, TooOften):
        return JSONResponse({"detail": str(error)}, status_code=429)
    # the sandbox's fault rather than the request's, and the run still counts
    if isinstance(error, Faulted):
        return JSONResponse({"detail": str(error)}, status_code=503)
    status = 404 if isinstance(error, Missing) else 409
    return JSONResponse({"detail": str(error)}, status_code=status)

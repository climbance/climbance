"""`python -m climb.api`: the API, and the built pages where
CLIMB_PAGES names them. Locally Vite serves the pages instead, on the same
origin: `api/README.md` gives why."""

import argparse
import json
import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from dotenv import find_dotenv, load_dotenv
from fastapi import FastAPI

from climb.api.app import create_app
from climb.api.context import features_named
from climb.api.signin import SignIn
from climb.calls import BASE_URL
from climb.calls.openrouter import AsyncOpenRouter
from climb.lab.hosted import BACKOFF, HostedModels
from climb.storage import Database

# the port `web/vite.config.ts` proxies `/api` to
PORT = 8000


def app() -> FastAPI:
    root = Database(url=os.environ.get("DATABASE_URL"))
    return create_app(
        root,
        sign_in=SignIn.from_environ(os.environ),
        dev_login=os.environ.get("CLIMB_DEV_LOGIN") or None,
        hosted_author=os.environ.get("CLIMB_AUTHOR_ID") or None,
        pages=Path(pages) if (pages := os.environ.get("CLIMB_PAGES")) else None,
        lifespan=_models,
        features=features_named(os.environ.get("CLIMB_FEATURES")),
    )


@asynccontextmanager
async def _models(app: FastAPI) -> AsyncGenerator[None]:
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        yield
        return
    # imported on use, as `climb`'s commands import it
    from openai import AsyncOpenAI  # noqa: PLC0415

    async with AsyncOpenAI(api_key=key, base_url=BASE_URL) as client:
        app.state.ai_transport = AsyncOpenRouter(client)
        # the client retries on its own too, which the lab's limit on a call
        # leaves no time for
        once = client.with_options(max_retries=0)
        app.state.lab_runs.models = HostedModels(AsyncOpenRouter(once, backoff=BACKOFF))
        try:
            yield
        finally:
            app.state.ai_transport = None
            app.state.lab_runs.models = None


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m climb.api")
    parser.add_argument("--reload", action="store_true", help="restart when the source changes")
    parser.add_argument(
        "--openapi", action="store_true", help="print the OpenAPI schema the page is typed from"
    )
    args = parser.parse_args()
    if args.openapi:
        print(json.dumps(app().openapi(), indent=2))
        return
    load_dotenv(find_dotenv(usecwd=True))
    # by import path: a reload re-imports the factory rather than reusing an app
    uvicorn.run(
        "climb.api.__main__:app",
        factory=True,
        host="127.0.0.1",
        port=PORT,
        # a page watching a lab holds its response open, which a reload would
        # wait for
        timeout_graceful_shutdown=1,
        reload=args.reload,
        reload_dirs=["src"] if args.reload else None,
    )


if __name__ == "__main__":
    main()

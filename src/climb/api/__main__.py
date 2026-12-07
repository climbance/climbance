"""`python -m climb.api`: the API, and the built pages where
CLIMB_PAGES names them. Locally Vite serves the pages instead, on the same
origin: `api/README.md` gives why."""

import argparse
import json
import os
from pathlib import Path

import uvicorn
from climb_harness import launch_locally
from climb_harness.serve import RemoteModels
from dotenv import find_dotenv, load_dotenv
from fastapi import FastAPI

from climb.ai_sitting import Grader, graders
from climb.api.app import create_app
from climb.api.context import features_named
from climb.api.signin import SignIn
from climb.calls import BASE_URL, OpenRouter, Transport
from climb.runner.ai import through_broker
from climb.runner.remote import BROKER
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
        ai_grader=_ai_grader(),
        ai_transport=_ai_transport(),
        features=features_named(os.environ.get("CLIMB_FEATURES")),
    )


def _ai_grader() -> Grader | None:
    # the variable `climb ai-task grade` reads too; the server names the broker
    models = os.environ.get("CLIMB_HARNESS_MODELS")
    if not models:
        return None
    broker = os.environ.get(BROKER)
    return graders(through_broker(broker) if broker else launch_locally, RemoteModels(models))


def _ai_transport() -> Transport | None:
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        return None
    # imported on use, as `climb`'s commands import it
    from openai import OpenAI  # noqa: PLC0415

    return OpenRouter(OpenAI(api_key=key, base_url=BASE_URL))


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
        reload=args.reload,
        reload_dirs=["src"] if args.reload else None,
    )


if __name__ == "__main__":
    main()

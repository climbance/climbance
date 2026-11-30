"""Models over HTTP, for a harness on a Python the `local` extra has no wheels
for. `python -m climb_harness.local` serves the local models."""

import json
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import cast

from climb_harness.gateway import Models

# a run's embedding of a whole corpus, well within it
BODY_LIMIT = 64 << 20


def server(models: Models, port: int, host: str = "127.0.0.1") -> ThreadingHTTPServer:
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", 0))
            if length > BODY_LIMIT:
                return self.send_error(413)
            body = json.loads(self.rfile.read(length))
            if self.path == "/embed":
                result: object = models.embed(body["texts"])
            elif self.path == "/rerank":
                result = models.rerank(body["query"], body["documents"])
            elif self.path == "/embed_tokens":
                result = models.embed_tokens(body["texts"])
            elif self.path == "/rerank_tokens":
                result = models.rerank_tokens(body["query"], body["documents"])
            else:
                return self.send_error(404)
            data = json.dumps({"result": result}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, format: str, *args: object) -> None:
            pass

    return ThreadingHTTPServer((host, port), Handler)


class RemoteModels:
    """The models a `server` answers for, reached at `url`."""

    def __init__(self, url: str, timeout: float = 300) -> None:
        self.url = url.rstrip("/")
        self.timeout = timeout

    def _post(self, path: str, body: dict[str, object]) -> object:
        request = urllib.request.Request(
            self.url + path, json.dumps(body).encode(), {"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(request, timeout=self.timeout) as response:
            return json.load(response)["result"]

    def embed(self, texts: list[str]) -> list[list[float]]:
        return cast(list[list[float]], self._post("/embed", {"texts": texts}))

    def rerank(self, query: str, documents: list[str]) -> list[float]:
        return cast(list[float], self._post("/rerank", {"query": query, "documents": documents}))

    def embed_tokens(self, texts: list[str]) -> int:
        return cast(int, self._post("/embed_tokens", {"texts": texts}))

    def rerank_tokens(self, query: str, documents: list[str]) -> int:
        body: dict[str, object] = {"query": query, "documents": documents}
        return cast(int, self._post("/rerank_tokens", body))

# The engine's image: the API, the pages' built files, the migrations, and the
# compose file the server deploys with. `docs/architecture/concepts/deployment.md` gives why
# the image carries that compose file.

FROM node:26-slim AS pages
WORKDIR /repo
# the manifests alone first, so a page edit reuses the installed layer. Every
# workspace's manifest is named, since npm installs knowing every member
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/editor/package.json packages/editor/
COPY web/package.json web/
RUN npm ci --workspace web --workspace packages/core --workspace packages/editor
COPY packages/core/ packages/core/
COPY packages/editor/ packages/editor/
COPY web/ web/
RUN npm run build --workspace web

FROM python:3.15.2-slim AS engine
COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY pyproject.toml uv.lock ./
# the harness, a workspace member: the broker reads its driver, and the
# runner's relay imports its exchange
COPY packages/harness packages/harness
RUN uv sync --frozen --no-dev --no-install-project
COPY README.md ./
COPY src src
# --no-editable: the package is copied into the environment, so the final stage
# carries no source tree
RUN uv sync --frozen --no-dev --no-editable

FROM python:3.15.2-slim
# a submission runs in the container the broker starts rather than in this one,
# and the process answering requests still owns nothing it does not need
RUN useradd --create-home --uid 10001 engine
# the binary alone: the broker starts a run's container through it, and no
# daemon runs in this image
COPY --from=docker:29-cli /usr/local/bin/docker /usr/local/bin/docker
WORKDIR /app
ENV PATH=/app/.venv/bin:$PATH CLIMB_PAGES=/app/web/dist
COPY --from=engine /app/.venv .venv
COPY alembic.ini ./
COPY migrations migrations
COPY deploy deploy
COPY --from=pages /repo/web/dist web/dist
USER engine
EXPOSE 8000
# 0.0.0.0 inside the container, which `deploy/compose.yaml` publishes on the
# server's loopback address alone
# a page watching a lab holds its response open, and a stop would wait for it.
# Under the 10 seconds docker allows before it kills the process
CMD ["uvicorn", "--factory", "climb.api.__main__:app", "--host", "0.0.0.0", "--port", "8000", "--timeout-graceful-shutdown", "8"]

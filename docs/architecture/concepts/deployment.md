# Deployment

The engine runs on one virtual server, and Docker Compose starts its
containers. The API, the frontend's files, Postgres and the sandbox share that
server. A host running only functions is rejected, since a submission needs a
container runtime. This file gives the shape the engine depends on: one server,
what shares it, and what a failure costs. The provider, the sizes and the
commands that build the server are in the deployment repo.

## The server

- **Postgres writes to storage that outlives the server.** A lost server is
  replaced by creating another and attaching that storage again, so losing the
  server costs the time a rebuild takes rather than the log.
- **A daily timer deletes accounts unused for 365 days**, by running
  `climb log prune` in the API's container. `../api/sign-in.md` gives the rule
  it applies.
- **Every service logs to the host's journal, which keeps 14 days.** Docker's
  default log driver keeps every line until the disk fills. The privacy policy
  states the 14 days, and the deployment repo sets the journal's retention.
- **One server carries no failover, and that is accepted.** A second server
  carries a second Postgres, which needs replication, automatic failover and a
  rule stopping both servers from accepting writes at once. The failures this
  size of deployment meets are a bad deploy, a full disk and a submission
  eating the memory, and a second server answers none of them.
- **The server, the volume, the firewall and the commands that rebuild them
  live in a private repo of their own.** This repo is read as public, and the
  server's address is not.

## Deploying an image

- **The image carries the compose file it is deployed with, at
  `/app/deploy/compose.yaml`, and the server extracts that file from the image
  it pulled.** The server clones no repository and holds no credential reading
  one.
- **A push or manual CI run on `main` can deploy after the check job passes.**
  Pull requests run the checks. The performance budget runs independently.
  The deploy job publishes the image and sends its digest to the server.
  The SSH key carries a forced command that accepts a deployment digest.
  A newer main run waits for an active main run to finish.
- **Secrets reach the server as a file the server alone holds.** Whoever can
  pull an image can read what was built into it, so a secret is never built in.
- **The migration service runs `alembic upgrade head` after Postgres becomes
  healthy.** Compose waits for a successful migration before starting the
  new API. Redeploying an older digest restores its code, Compose file and
  proxy configuration. The database stays on its current revision. An older
  image needs a compatible schema or a matching database restore.

## Backups and recovery

- **The daily backup copies a compressed SQL dump off the server.** The
  private deployment repo owns the timer and the bucket setup. Its scratch
  restore reports counts of tables, problems, sittings and attempts. Its
  SQL client can continue after a statement fails.

The live restore checks the gzip, stops the API, saves the database it is
about to replace, and loads the dump into a fresh database in one transaction.

For a scratch restore that fails on the first SQL error, load the dump into
an empty database with `psql -X -1 -v ON_ERROR_STOP=1`. Check its Alembic
revision, upgrade it with the intended image, and run `climb seams`. Compare
account and activity records as well as table counts. Restoring a dump also
restores the accounts and records it held when taken.

**Retention discrepancy.** The privacy notice promises backup deletion
within 30 days. The deployment runbook specifies a 30-day object lock,
hiding after 90 days and deletion one day later. The lock sets the earliest
deletion date. The live expiry remains unverified.

## Reaching the store

- **Postgres listens on the server's loopback address, and a command run off
  the server reaches it through an SSH tunnel.** Generation normally writes
  to the local store. Corpus publication and commands such as `just prod seams`
  use the tunnel to reach the deployed store.
- **Opening the database's port to the author's address is rejected.** An open
  port is reachable from outside the server, and a password guards it. The
  tunnel is guarded by a key instead, and it opens no further port.

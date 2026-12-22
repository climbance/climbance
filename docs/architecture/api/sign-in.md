# Sign-in

The engine's user, whose id every private record carries, and the way a person
reaches it. Google and GitHub hold each identity and its login. A person signs
in through one of the two, and the engine stores no password. Password resets,
second factors and leaked credentials are the provider's to handle, so no
credential handling is the engine's own.

## Providers and identities

- **Authlib handles OAuth state and PKCE for both providers.** Google's
  OpenID Connect flow also checks the nonce on the ID token. GitHub supplies
  the account id and verified primary email through its API. The engine
  keeps its own session cookie on the pages' origin.
- **Every sign-in asks the provider to show its account chooser, with
  `prompt=select_account`.** Without the prompt, a browser already signed in to
  one Google or GitHub account signs in as that account. A person with two
  accounts could then not pick the other. Signing out of the engine leaves the
  provider's session in place.
- **An `identities` row links a provider's user id to a user id the engine
  mints at the first sign-in.** The log keys on the engine's id, so adding or
  replacing a provider rewrites no record.
- **A new account whose email matches another account's joins that account's
  user, so one person reaches one log through Google or GitHub.** The email
  counts only where the provider verified it. An address added and never
  verified would otherwise join the log of whoever holds that address.
- **Sign-in by email is deferred until a user needs it.** An emailed link, a
  managed provider or a company's own sign-in would each be one more provider
  an `identities` row names.

## Sign-up

- **Anyone may sign up, at a pace of 20 new users a day and up to 200 users
  in all.** The callback mints a user for a verified email no account holds
  while fewer than 20 users were minted in the last 24 hours and fewer than
  200 exist. A signed-in user's code runs on the engine, so the pace bounds
  how many strangers can reach the sandbox before its hardening is proven.
- **The limits gate only the minting of a user.** An existing user signs in
  past them, and so does a new identity joining an existing user by its
  email. Every user counts toward both limits.
- **Past either limit, the callback stores no user, identity or session, and
  the login page says today's places are taken.** A person refused comes back
  on a later day. A waitlist was rejected: letting a listed person in later
  needs an email to tell them, and the engine sends no email.
- **The author removes an abusive account with `climb log
  delete --user`.** The command runs the deletion the account menu runs, and
  asks for the user id typed back, as `climb log erase` does. A
  block that keeps the email from signing up again is deferred until one
  account needs it.
- **The two limits are constants in the sign-in code, raised by a commit.**
  The ceiling of 200 is the trigger for the sandbox's further isolation, as
  `../sandbox/README.md` gives. The dev login is never limited, since it
  answers on loopback alone.

## Author access

- **`CLIMB_AUTHOR_ID` names the signed-in user who can read the hosted
  author pages.** The hosted engine disables author access when the variable
  is unset. A local engine also grants author access to its dev login on
  loopback. `../web-app/pages/author/README.md` describes the guard.
- **An author signs in as any user does, and keeps one log.** The author is
  also a learner, and the eval set and the by-hand passes read the author's
  own log. A separate account for authoring would split that log from the
  pages reading it, and would duplicate the sign-in.

## Features a deployment switches on

- **A feature answers every user only where the deployment names it in
  `CLIMB_FEATURES`**, a list separated by commas. `assistant` and `lab`
  are the features. A deployment naming none serves the practice loop, the
  cards and the knowledge modules.
- **A route of a feature that is off answers 404, as a path naming no route
  does.** A page the web app links from nowhere still leaves its routes open
  to a request sent by hand. Each turn on an `assistant` route calls a hosted
  model, so that route open to every user spends the deployment's money.
- **The feature gate checks the signed-in user first.** An absent or expired
  session receives 401. A signed-in learner receives 404 when the feature
  is off. Ordinary practice remains available on shared routes.
- **Each feature is a set of routes.** `assistant` holds the conversation,
  the suggestions and the runs under `/api/sittings/{sitting_id}`, and the
  minting of an assisted sitting. `lab` holds the routes under `/api/lab`.
- **The author reaches every feature, on or off.** `## Author access` gives
  who the author is. The author checks a feature on the deployed engine
  before the deployment names it.
- **A name the engine does not know stops the API at its start.** A mistyped
  name skipped without an error would leave its feature off.
- **The setting is read once, at the start.** Switching a feature on restarts
  the API, as a deploy does.
- **`/api/me` names the features answering the user**, and the author's
  account names every one. The navigation hides the AI Engineering entry by
  it, and the lab's page reads as not found. The routes keep the guard.

## Sessions

- **A session expires 30 days after sign-in.** Later requests update its
  last-use time without extending its lifetime. The cookie is `HttpOnly` and
  `SameSite=Lax`, with `Secure` on an HTTPS sign-in origin. The session row
  remains available to the idle-account check after expiry or revocation.
- **`GET /api/me` returns the session expiry in `X-Session-Expires`.**
  The browser uses this time to bound offline access to its local copy.
  The response carries `Cache-Control: no-store`. Only the HTTP-only
  cookie carries the token.
- **The table holds the hash of each token, and never the token.** A copy of
  the table then signs nobody in.
- **A request naming a user without a live session answers 401, and the pages
  send the browser to the login page.** The login page offers each configured
  provider and the dev login, and needs no session itself.
- **Signing out revokes the session and clears its cookie.** The endpoint
  also returns 204 when the session is already gone. The web client names
  the account whose copy it will erase. If the cookie now belongs to another
  live account, the server returns 409 and the tab reloads with both copies
  preserved.
- **A session records when it last signed a request in, written at most once
  a minute.** `climb log prune` reads the last use to the day, and most
  requests then read the session and commit nothing.

## The dev login

- **A dev login signs in with no provider, for local work, as the user
  `CLIMB_DEV_LOGIN` names.** Setting the variable enables the dev login, and
  two guards keep it off a deployed engine.
- **The app refuses to start with the flag beside a provider's client.** A
  deployed engine signs its users in through a provider, so it carries one.
- **The API offers and serves dev login on a loopback listener.**
  The routes check the ASGI server address for `127.0.0.1` or `::1`. A reverse
  proxy forwarding to that listener reaches it on loopback too, so the
  deployment must keep dev login off a publicly proxied service.

## The hosted log

- **The hosted engine starts with an empty log, the author's included.** The
  author's account is linked to a user minted at its first sign-in, as every
  account is.
- **The records written before hosting stay in the local database**, under the
  ids the terminal and the local API wrote them under. The dev login signs in as
  the user `CLIMB_DEV_LOGIN` names, and the terminal reads that user's log
  by default.
- **No record is copied from the local log to the hosted one.** The local log
  held a handful of sittings and attempts when hosting was decided. Carrying
  them over would take a copy of the log and an account linked to an id the
  engine never minted, for records nothing reads.

## Deleting an account

- **Deleting the account erases the log, then deletes the user in the same
  transaction.** The user's identities and sessions go with it. Signing in
  again is a new sign-up under the limits and mints a new user.
- **The engine deletes an account no session has used for at least 365
  days, as the user's own deletion does.** Open sign-up
  leaves accounts nobody returns to, each holding an email and a log. Short
  of that period the record is kept, since the board and the schedule read
  it. The privacy policy states the retention periods.
  The backup settings are documented in
  [Deployment](../concepts/deployment.md#backups-and-recovery).
- **`climb log prune` runs this deletion, once a day, from a timer on the
  server beside the dumps.** The latest use of any session counts, and a
  user no session names counts from its minting. Pruning rechecks each
  candidate under the account lock before deleting it. The command
  asks for no confirmation, since no one is at the terminal when the timer
  runs it.
- **The deletion asks for the account's name typed back, and the engine checks
  it.** The name is the one the account menu shows: the verified email, or the
  user id where no provider linked one. The client signs out after the
  deletion without sending its outbox, since the outbox belongs to the deleted
  log.

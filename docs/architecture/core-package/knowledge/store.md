# A client's store

The web app runs the rules from `packages/core`, and keeps a copy of the
content and of the user's log on the device.

## The copy

- **A client keeps the snapshot and the user's log between launches.** The
  web app normally confirms the session with `/api/me`, then opens that user’s
  IndexedDB copy and reads it before refreshing the snapshot and log.
- **A launch then syncs from the copy's cursor.** A copy that is gone, after
  a cleared browser, syncs with no cursor and receives the whole log again.
  The engine's log is the truth, and a copy is only ever rebuilt from it.
- **The snapshot is revalidated by its ETag.** The content moves only at a
  seed, so an unchanged snapshot answers 304 and the copy stands.
- **The copy is keyed to the signed-in user.** A second account signed in on
  the same device would otherwise read the first account's log and upload
  its outbox under the wrong user. The web app keeps one IndexedDB database
  per user. A session change in another tab closes the old copy and reloads
  the page. Pending records remain in the
  original user's database until that user signs back in.
- **A session the engine revoked or let expire keeps the copy.** The web app
  returns to the login page, and the outbox waits for the same user's next
  sign-in. Another account signing in reads only its own copy.
- **A deleted account's copy on another device stays until the browser's data
  is cleared.** That device's session is refused as a revoked one is. The
  engine keeps no trace of a deleted user to answer the device with.
- **Signing out checks the outbox, revokes the session and erases the copy.**
  A copy left behind keeps a user's log readable on a shared device. If
  records remain unsent, the user chooses whether to discard them.
- **A web tab closes its copy when another tab deletes it, then reloads.**
  IndexedDB holds a deletion until every open connection closes. One more
  open tab of the same user would otherwise stall a sign-out or an account
  deletion. The reloaded tab finds the session gone and shows the login page.

## The outbox

- **A record the engine has not acknowledged waits in the outbox.** The
  outbox is part of the copy, so a record survives a closed tab and a lost
  connection. On upgrade, older copies reread from the first cursor to
  recover any records missed during overlapping uploads, keeping unsent work.
- **An answer schedules a sync within ten seconds.** Answers given in
  quick succession then travel in one upload. Every other record is sent at
  once, since a status or a limit changes what another device
  serves.
- **The web app also syncs on reconnection and when the page becomes visible.**
  Records from other devices then reach the schedule before the next pick.
- **Every upload returns the records written since the cursor.** An answer
  given on another device reaches an open web page at the page's next sync.
- **A record leaves the outbox once the engine stored it, knew it already
  or refused it.** The engine refuses a line that names content the store
  does not hold, or a line its record's fields do not validate. The client
  removes a refused line from local history in the same sync.
- **Each refused line is sent to the author as a client error report**,
  naming its kind, its `client_id` and the engine's reason. The client shows
  the user nothing, since the learner cannot correct a removed question or a
  client's malformed line, and the author can.
- **The schedule replays a merged record at its own `t`, the time it was
  given on its device.** Answers given offline on two devices interleave by
  `t`. The order the engine stored the records in moves only the cursor.

## Offline

- **A queue keeps serving while the connection is down**, since the rules
  and the copy are on the device.
- **The service worker opens the app offline** after the first complete
  install. `../../web-app/README.md` gives the cache and update rules.
- **The browser remembers the last confirmed user id and the session expiry**
  in local storage. While disconnected it can reopen that user's IndexedDB
  copy until expiry. A refused session clears the selection. Unsent answers
  stay in the owner's copy until the same learner signs back in.
- **Each upload follows a fresh session check.** The server also checks the
  user id on the upload itself in case the session changed between requests.
  A different account cannot receive the previous learner's records.
- **An offline device learns of remote revocation on reconnection.** Anyone
  sharing the same browser profile can use the active offline session until
  then or until it expires. Sign out while connected before sharing a device.
  Shared profiles requiring separate offline identities would need a local
  unlock before opening a copy.
- **The web app's records name the device `web`.** A browser carries no
  stable device name, and telling one browser from another would answer no
  question the schedule asks.

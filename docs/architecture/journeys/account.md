# The account

A user opens the account menu, changes the settings, sends feedback, exports
the record, and signs out or deletes the account. This page follows the
`account` journey in `../model.toml`. It starts at the account menu. It ends
signed out, or with the account deleted.

`../web-app/pages/settings/README.md` gives the settings, and
`../api/sign-in.md` gives the sessions and the deletion. This page cites them
rather than restating them. Each component below is named by its id in
`../model.toml`.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Learn and review](workflows.md#learn-and-review) | Change study scope or availability<br>Set study limits<br>Persist and reconcile study records |
| [Account and support](workflows.md#account-and-support) | Admit a user and establish a session<br>End a session<br>Set client preferences<br>Send feedback and surface client or runner faults<br>Export a user's record<br>Erase records or delete an account |

## 1. The account menu

- **The account menu sits at the right of the navigation.** The menu names
  who the session signs in as: the address the provider verified, with the
  engine's own id under it. A user the dev login reached is named by the id
  alone.
- **The menu links Settings and offers sign-out.**
  [Account menu](../web-app/pages/shell/README.md#the-account-menu)
- **`core-account` in the shared core names what the menu and the settings
  offer.**

## 2. The settings

- **The settings are `/settings`.** The page reads in one order: the
  account, the study settings, the sync, feedback, then the record.
  [Settings](../web-app/pages/settings/README.md)
- **The account names every Google or GitHub account connected to the user,
  oldest first.** A connected account's address is shown only where it
  differs from the name above it.
- **The study settings are the daily limit on new questions and the exam
  size.** Each field names its range, 0 to 200 and 1 to 500. Save waits until
  both fields hold a value in range and one of them changed.
- **A saved study setting is a record of the user's log**, sent as a
  `setting` sync line through `knowledge-sync`. A value saved on one device
  then stands on every other.
- **The sync reads its state and offers Sync now.**

## 3. The colour scheme

- **The web app switches between light and dark from the navigation**, where
  a reader at a desk reaches the switch.
- **The choice stays in the browser, and no record stores it.** The choice is
  about one screen rather than the account.

## 4. Feedback and the error screen

- **Send feedback opens a dialog**, from the settings and from the error
  screen. The note is required, and at most 2000 characters.
- **`feedback` stores the note as a `Feedback` record**, naming the client and
  the page it was sent from. A user's notes are capped at 10 a minute and 60
  an hour. `../api/feedback.md` gives the record.
- **The author reads every note on the inbox**, which `author-review.md`
  follows. No reply reaches the user, since a reply is deferred.
- **A screen that throws is replaced by the error screen.** The screen says
  the error was reported, and offers Reload and Send feedback.
- **The error screen's Reload reloads the page.** Leaving the page through
  the navigation also clears the error screen.
- **The client reports the error to the API, which writes the report as one
  line of its log.** The report carries no code the user typed.
  `../api/README.md` gives the report under Client error reports.

## 5. Exporting the record

- **Export the record saves every record of the user's log as one JSON
  file.** The web app downloads the file.
- **The export holds every record an erasure deletes**, the card runs, the
  recall attempts and the feedback included. `../concepts/log-records.md`
  gives the export.
- **Exporting stores nothing.**

## 6. Signing out

- **Sign out sits in the account menu and in the settings.** The client sends
  the outbox first, then deletes the device's copy of the content and the log.
- **An outbox that cannot be sent is named before the sign-out discards it**,
  so the user decides whether those records are lost.
- **The sign-out revokes the session and clears its cookie.**
- **The provider's own session stays in place.** The next sign-in shows the
  provider's account chooser, so the user may pick another account.

## 7. Deleting the account

- **Delete the account sits last on the settings**, since the deletion is the
  one act there that cannot be undone.
- **The deletion asks for the account's name typed back, and the engine checks
  it.** The name is the verified email, or the user id where no provider
  linked one.
- **`sign-in` erases the log, then deletes the user in the same transaction.**
  The identities and the sessions go with the user.
- **The client signs out without sending the outbox**, since the outbox
  belongs to the deleted log.
- **Another device keeps its copy of the deleted account until its data is
  cleared.** Its session is refused as a revoked one is, and the engine keeps no
  trace of the user to answer it with, as `../core-package/knowledge/store.md`
  gives.
- **Signing in again is a new sign-up under the pace**, and mints a new user,
  as `first-run.md` follows.
- **The engine also deletes an account no session has used for 12 months.**
  `climb log prune` runs the deletion daily.

## What each step stores, and what reads it

| Step | Stores | Read later by |
|---|---|---|
| Save on the study settings | a setting change, in `setting_changes` | `queues`, for the daily limit; the exam's size; every device after its sync |
| Restore | a module status change | `queues`; the home's rows |
| The colour scheme | nothing in the store, the choice on the device | that device's screens |
| Send feedback | a `Feedback` record | the author's inbox, through `author-reads`; the export; an erasure |
| A screen that threw | a line of the API's log | the operator, for the log's 14 days |
| Sign out | the outbox sent; the session, revoked | the engine's log, through `knowledge-sync`; the device's copy is deleted |
| Delete the account | nothing; the log and the user are deleted | the next sign-in, which mints a new user |

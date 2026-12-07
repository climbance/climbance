# Native app

The native app schedules the knowledge queues offline. It runs the knowledge
module's rules from `packages/core`, and syncs with the engine through the API.
The app is frozen, as `## The freeze` gives.

- **The app answers questions with no network.** A queue picks each question at
  the moment it is needed, so a round trip per pick would stall practice on a
  train or a plane.
- **The app served the knowledge modules first, and the rest of the engine
  followed feature by feature.** The phone now holds every page but the
  deletion page, an AI task's sitting and the author pages.
  `../core-package/screens.md` lists what each client holds.
- **The app runs on Android first, and iOS follows from the same code.** It is
  installed directly from a build signed by a key kept out of git. A store
  release is deferred until someone other than the author installs it.
- **A tab out of view is frozen, and renders the store's latest value when it
  is back in view.** Every record rebuilt the board on every mounted screen,
  so only the tab in view renders. React drops a context change made while
  the tab is frozen, for a reader below a memoized component such as a
  navigator's screen. `ui/frozen.tsx` therefore provides the store again below
  the freeze, from a value read outside it.
  `ui/frozen.test.tsx` freezes a memoized screen, changes the store and thaws
  it.

## The freeze

The native app is frozen at commit `3abedf78`, of 2026-12-07. The web app is
the one client developed until the freeze ends.

- **A change to the web app or to `packages/core` is not mirrored in
  `native/`.** The web app's pages are being redesigned, and each mirrored
  change ported the phone to a layout the web app later replaced.
- **This file and the phone column of `../core-package/screens.md` describe
  the phone as it stood at that commit.** A difference between that record
  and the web app is expected during the freeze. The rule that a doc wins
  over the code does not apply to `native/` until the freeze ends.
- **No check compiles or tests `native/` on a commit or in CI.** `just
  native-test` runs its type check and its tests by hand. A changed
  signature in `packages/core` can therefore break the frozen app without
  failing a check.
- **A phone file importing an export removed from `packages/core` is deleted
  with the export.** The client graph check resolves every imported name, so
  the import would fail the commit. The cold sitting's screen and panel left
  the phone this way on 2026-12-07.
- **Shared logic and words still go in `packages/core`.** The phone then
  needs its screens ported when the freeze ends, and its rules come with the
  package.
- **The freeze ends in one pass porting the phone to the web app as the web
  app then stands.** The pass starts once the web app's redesign is applied
  and a store release is scheduled.

## The reminder

- **The phone reminds the user of due reviews with one local notification,
  scheduled on the phone.** The notification fires at the first reminder hour
  at or after the earliest review, and names how many reviews are due then. No
  server sends a push, so the reminder needs no connection.
- **The phone reschedules the reminder after each sync, each finished session,
  each module status change and each saved setting.** A new reminder hour then
  applies at once. Signing out cancels the reminder, since the phone no longer
  holds the log it counts.
- **The phone asks for permission once, at the first reminder it schedules.**
  A refused permission schedules nothing.

## Typing code

- **A sitting and a recall are typed on both clients.** The phone types them
  through a keyboard of the app's own, since the system keyboard hides the
  symbols code is made of and completes words. `../core-package/screens.md`
  lists what each client holds.
- **The phone's code editor is the one WebView, inside a native screen:
  CodeMirror, typed through the app's own keyboard.** One editor setup then
  serves both clients. The system keyboard is the part of a WebView that
  handles worst, and the app's keyboard replaces it.
- **A key reaches CodeMirror as typed input, after a forced parse.** CodeMirror
  reindents `else:` only on a transaction marked `input.type`, and reads a
  syntax tree its parser fills in idle time. Without both, `else:` kept the
  indentation of the line above it.
- **Enter after `else:` indents to the level of `else` rather than of its
  body.** Node reproduces it with the same packages, so the web's editor does
  the same, and the dedent and indent keys correct it on the phone.

## The editor's measurements

- **A key reached the painted editor in 23 ms at the median.** On 2026-11-11 a
  nine-line binary search was typed through the app's keys on a Redmi Note 13
  Pro 5G at 120 Hz. Over 126 keys, the time from the press to the second
  animation frame after CodeMirror applied the key was 23 ms at p50, 27 ms at
  p90 and 48 ms at most. The message across the bridge took 6 ms of it.
- **The editor scrolled as a native list does.** Over the same flings and
  drags, the editor and the native Problems list each missed one frame deadline
  in about 4,000 frames. The editor's frames took longer: 11 ms against 9 ms at
  p50, and 19 ms against 14 ms at p99.

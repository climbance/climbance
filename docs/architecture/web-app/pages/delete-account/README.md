# The deletion page

The page at `/delete-account`, under no section and open without a session.
The Play listing and its data-safety form name this address, and Play requires
a page reachable without the app.

[`delete-account.md`](delete-account.md) draws the page at low fidelity.

- **The deletion page is one text in `packages/core`, read on the web
  alone.** The phone deletes the account from Settings, so the phone needs no
  screen for the page. The text names the settings labels a user presses, and
  a test fails when a label changes without the text.
- **The page says what deletion keeps.** Play requires the page to name the
  data kept and for how long: the backups for 30 days, and the server's log
  for 14. The privacy policy states both, and the two texts change together.

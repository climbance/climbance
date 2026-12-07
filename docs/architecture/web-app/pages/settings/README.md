# The settings

The page at `/settings` and the phone's Settings screen, under no section.
The account menu opens it, as `../shell/README.md` gives.

- **The settings are a page of their own, `/settings`, as on the phone.** The
  page reads as the phone's Settings screen does: the account first, then
  the Study settings, the daily limit on new questions and the quiz size.
  A reader of either client then finds a standing choice in the same place.
  Feedback comes before the record. The record's export and the account's
  deletion come last on both clients, since the deletion is the one act there
  that cannot be undone.
- **The page is one centred column, at most 720px wide.** The title takes
  the title role, below the display a reading page takes, and its lead line
  is meta in the muted colour. Each section's heading is the small section
  heading. A page of standing choices is scanned for one row, and a display
  title would push the rows below the fold.
- **A study setting is a record of the user's log**, so a change on one client
  stands on the other. `../../../api/knowledge-log.md` gives the records. The
  device name and the reminder hour are about one phone, and stay on the
  phone's screen alone.
- **The account shows the address under `Email`, and the engine's id under
  `User ID · for support`.** The id is set in code type, cut by an ellipsis
  where it does not fit, with an outline Copy press beside it. Support finds
  a user's records by the id, and nobody types a 32-character id by hand.
- The web syncs study progress automatically. The phone also shows sync
  status and a manual Sync now button in Settings.

Save becomes available when the daily limit and quiz size are both valid
and at least one value has changed. Connected accounts are listed oldest
first. An address is displayed separately when it differs from the
address that names the signed-in user.
